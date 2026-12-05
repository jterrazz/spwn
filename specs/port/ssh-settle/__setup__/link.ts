import type { Duplex } from 'node:stream';
import { BaseAgent, Client, Server, utils } from 'ssh2';
import type {
    Algorithms,
    Channel,
    ChannelError,
    Connection,
    Negotiated,
    OtherContext,
    ParsedKey,
    PublicKeyContext,
} from 'ssh2';

import type { DeviceKey } from './enclave.ts';
import { fingerprintOf, lineOf, typeOf } from './wire.ts';

// value: the lists the Go link sets (`core/engine/link/internal/infrastructure/door/key.go:23-33`, `guest.go:18`),
// word for word.
export const goLink = {
    cipher: ['chacha20-poly1305@openssh.com', 'aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
    deviceKey: ['ecdsa-sha2-nistp256'],
    guestHostKey: ['ssh-ed25519'],
    hmac: ['hmac-sha2-256-etm@openssh.com', 'hmac-sha2-512-etm@openssh.com'],
    kex: ['mlkem768x25519-sha256', 'curve25519-sha256'],
} as const;

// value: the Go lists as ssh2 holds them on Bun: every list set, none left for the library to fill, compression set
// to the `none` the Go link speaks alone; left out, the two ssh2 cannot speak there: `mlkem768x25519-sha256`, which
// ssh2 has not, and `chacha20-poly1305@openssh.com`, which ssh2 drops since Bun's `node:crypto` has no `chacha20`.
export const linkAlgorithms = (serverHostKey: readonly string[]): Algorithms => ({
    cipher: ['aes256-gcm@openssh.com', 'aes128-gcm@openssh.com'],
    compress: ['none'],
    hmac: [...goLink.hmac],
    kex: ['curve25519-sha256'],
    serverHostKey: [...serverHostKey],
});

export const handshake = 10_000;
export const tries = 2;
const attempts = 128;
export const version = 'spwn';
export const channelType = 'link@spwn';
const most = 16 << 20;
export const unknownChannelType = 3;

const parsed = (line: string): ParsedKey => {
    const key = utils.parseKey(line);
    if (key instanceof Error || Array.isArray(key)) {
        throw new TypeError(`no public key in ${line}`);
    }
    return key;
};

// value: the device key as ssh2's client signs a login with it: an agent of one key, whose signature is the
// enclave's, asked through a callback, so a signer that answers later fits.
class Enclave extends BaseAgent {
    readonly #key: DeviceKey;

    constructor(key: DeviceKey) {
        super();
        this.#key = key;
    }

    override getIdentities(callback: (error: Error | null, keys?: ParsedKey[]) => void): void {
        callback(null, [parsed(this.#key.line)]);
    }

    override sign(
        _key: ParsedKey,
        data: Buffer,
        _options: { hash?: string },
        callback: (error: Error | null, signature?: Buffer) => void,
    ): void {
        callback(null, this.#key.sign(data));
    }
}

// invariant: ssh2's server signs the key exchange with a host key it holds, synchronously
// (`lib/protocol/kex.js:731`); the door's key is the enclave's, so the host key handed is the public key with its
// signature replaced by the enclave's, and a placeholder where ssh2 asks for a private key it never reads.
const hostKeyOf = (key: DeviceKey): ParsedKey =>
    Object.assign(parsed(key.line), {
        getPrivatePEM: () => 'held by the enclave',
        sign: (data: Buffer) => key.sign(data),
    });

export interface Reply {
    body?: Buffer;
    refused?: string;
}

const written = (op: number, body: Buffer): Buffer => {
    const head = Buffer.alloc(5);
    head[0] = op;
    head.writeUInt32BE(body.length, 1);
    return Buffer.concat([head, body]);
};

const replyBytes = (reply: Reply): Buffer => {
    const fields: string[] = [];
    if (reply.body !== undefined && reply.body.length > 0) {
        fields.push(`"body":${JSON.stringify(reply.body.toString('base64'))}`);
    }
    if (reply.refused !== undefined && reply.refused !== '') {
        fields.push(`"refused":${JSON.stringify(reply.refused)}`);
    }
    return written(0x72, Buffer.from(`{${fields.join(',')}}`));
};

// value: the messages of one channel as the Go link frames them (`wire.go`): an op byte, four bytes of size, the
// body; a size past 16 MiB ends the channel.
const frames = async function* frames(
    channel: Duplex,
): AsyncGenerator<{ body: Buffer; op: number }> {
    let held = Buffer.alloc(0);
    for await (const chunk of channel) {
        held = Buffer.concat([held, chunk as Buffer]);
        while (held.length >= 5) {
            const size = held.readUInt32BE(1);
            if (size > most) {
                return;
            }
            if (held.length < 5 + size) {
                break;
            }
            yield { body: held.subarray(5, 5 + size), op: held[0] ?? 0 };
            held = held.subarray(5 + size);
        }
    }
};

export interface DoorTerms {
    readonly key: DeviceKey;
    readonly limit?: number;
    readonly recognize: (line: string) => boolean;
    readonly serve: (line: string, op: number, body: Buffer) => Reply | undefined;
    readonly told?: (what: string) => void;
}

const carry = async (terms: DoorTerms, line: string, channel: Channel): Promise<void> => {
    for await (const { body, op } of frames(channel)) {
        const reply = terms.serve(line, op, body);
        if (reply === undefined) {
            break;
        }
        channel.write(replyBytes(reply));
    }
    channel.close();
};

interface Judged {
    failures: number;
    line: string;
    nones: number;
    queries: number;
    seen: number;
}

// invariant: the Go door's `MaxAuthTries` 2 as x/crypto counts it (`ssh/server.go:665-1030` at v0.59.0): the first
// `none` is free, a key offered and refused costs nothing for its first two, a signature refused costs one, and the
// door hangs up at two; 128 requests of any kind end it too.
const judge = (
    terms: DoorTerms,
    judged: Judged,
    context: OtherContext | PublicKeyContext,
): boolean => {
    judged.seen += 1;
    if (context.method !== 'publickey') {
        judged.nones += context.method === 'none' ? 1 : 0;
        const free = context.method === 'none' && judged.nones === 1 && judged.failures === 0;
        judged.failures += free ? 0 : 1;
        return refused(judged, context);
    }
    const line = lineOf(context.key.data);
    const trusted =
        context.key.algo === 'ecdsa-sha2-nistp256' &&
        typeOf(context.key.data) === 'ecdsa-sha2-nistp256' &&
        terms.recognize(line);
    if (context.signature === undefined || context.blob === undefined) {
        if (trusted) {
            context.accept();
            return true;
        }
        judged.queries += 1;
        judged.failures += judged.queries <= tries ? 0 : 1;
        return refused(judged, context);
    }
    const verified =
        trusted && parsed(line).verify(context.blob, context.signature, context.hashAlgo) === true;
    if (verified && terms.recognize(line)) {
        judged.line = line;
        context.accept();
        return true;
    }
    judged.failures += 1;
    return refused(judged, context);
};

// value: a refusal answered, unless it is the one that spends the tries: x/crypto then hangs up without the last
// failure message (`ssh/server.go:1018-1030`).
const refused = (judged: Judged, context: OtherContext | PublicKeyContext): boolean => {
    const goesOn = judged.failures < tries && judged.seen < attempts;
    if (goesOn) {
        context.reject(['publickey']);
    }
    return goesOn;
};

const welcome = (
    terms: DoorTerms,
    connection: Connection,
    socket: Duplex,
    done: (said: string) => void,
): void => {
    const judged: Judged = { failures: 0, line: '', nones: 0, queries: 0, seen: 0 };
    connection.on('handshake', (negotiated: Negotiated) =>
        terms.told?.(`negotiated ${JSON.stringify(negotiated)}`),
    );
    connection.on('authentication', (context) => {
        if (!judge(terms, judged, context)) {
            terms.told?.('hung up: too many authentication failures');
            connection.end();
            setTimeout(() => socket.destroy(), 100);
        }
    });
    connection.on('ready', () => {
        if (!terms.recognize(judged.line)) {
            connection.end();
            return;
        }
        terms.told?.(`proved ${judged.line}`);
    });
    connection.on('channel', (type, accept, refuse) => {
        if (type !== channelType) {
            refuse(unknownChannelType);
            return;
        }
        void carry(terms, judged.line, accept());
    });
    connection.on('request', (_accept, reject) => reject?.());
    connection.on('error', (error) => done(`error: ${error.message}`));
    connection.on('close', () => done('closed'));
};

// invariant: one connection is answered as the Go door answers it (`door.go:88-139`): the protocol line
// `SSH-2.0-spwn`; both keys proved within the handshake's limit, or the socket is destroyed; the one channel
// `link@spwn` opened, every other type refused as unknown, every global request refused.
export const answer = (terms: DoorTerms, socket: Duplex): Promise<string> =>
    new Promise((resolve) => {
        let ended = false;
        const done = (said: string): void => {
            if (!ended) {
                ended = true;
                clearTimeout(late);
                resolve(said);
            }
        };
        const late = setTimeout(() => {
            terms.told?.('cut at the handshake limit');
            socket.destroy();
            done('cut at the handshake limit');
        }, terms.limit ?? handshake);
        const server = new Server({
            algorithms: linkAlgorithms(goLink.deviceKey),
            hostKeys: [{ key: hostKeyOf(terms.key) }],
            ident: version,
        });
        server.on('connection', (connection) => {
            connection.on('ready', () => clearTimeout(late));
            welcome(terms, connection, socket, done);
        });
        socket.on('close', () => done('closed'));
        server.injectSocket(socket);
    });

export interface Way {
    readonly ask: (op: number, body: Buffer) => Promise<Reply>;
    readonly close: () => void;
    readonly line: string;
    readonly negotiated: () => Negotiated | undefined;
    readonly open: (type: string) => Promise<'opened' | number>;
}

// value: the next reply of a channel, read from the one frame reader the way holds for its life: leaving a
// `for await` over a stream destroys it, so a reader is never made per ask.
const readReply = async (replies: AsyncGenerator<{ body: Buffer; op: number }>): Promise<Reply> => {
    const next = await replies.next();
    if (next.done === true) {
        throw new Error('the channel ended before a reply');
    }
    if (next.value.op !== 0x72) {
        throw new Error('the door answered with something that is no reply');
    }
    const read = JSON.parse(next.value.body.toString()) as { body?: string; refused?: string };
    return {
        body: read.body === undefined ? undefined : Buffer.from(read.body, 'base64'),
        refused: read.refused,
    };
};

const opened = (client: Client, type: string): Promise<Channel> =>
    new Promise((resolve, reject) => {
        client.channel(type, (error: ChannelError | undefined, channel) =>
            error ? reject(error) : resolve(channel),
        );
    });

const forwarded = (client: Client): Promise<Channel> =>
    new Promise((resolve, reject) => {
        client.forwardOut(
            '127.0.0.1',
            1,
            '127.0.0.1',
            2,
            (error: ChannelError | undefined, channel) =>
                error ? reject(error) : resolve(channel),
        );
    });

const connected = (
    client: Client,
    config: Parameters<Client['connect']>[0],
): Promise<Negotiated | undefined> =>
    new Promise((resolve, reject) => {
        let negotiated: Negotiated | undefined;
        client.on('handshake', (value) => {
            negotiated = value;
        });
        client.on('ready', () => resolve(negotiated));
        client.on('error', reject);
        client.connect(config);
    });

// invariant: a Mac is dialed only to the key this Mac paired (`dial.go:23-69`): the host key must be a P-256 key
// with the fingerprint given or the handshake is refused before this Mac's key signs; the login is the device key as
// `spwn`, within the handshake's limit; the one channel `link@spwn` is opened.
export const dial = async (sock: Duplex, key: DeviceKey, fingerprint: string): Promise<Way> => {
    const client = new Client();
    let answered = '';
    const negotiated = await connected(client, {
        algorithms: linkAlgorithms(goLink.deviceKey),
        authHandler: [{ agent: new Enclave(key), type: 'agent', username: 'spwn' }],
        hostVerifier: (blob) => {
            if (typeOf(blob) !== 'ecdsa-sha2-nistp256' || fingerprintOf(blob) !== fingerprint) {
                return false;
            }
            answered = lineOf(blob);
            return true;
        },
        readyTimeout: handshake,
        sock,
        username: 'spwn',
    });
    const channel = await opened(client, channelType);
    const replies = frames(channel);
    let queue = Promise.resolve();
    return {
        ask: (op, body) => {
            const asked = queue.then(async () => {
                channel.write(written(op, body));
                return await readReply(replies);
            });
            queue = asked.then(
                () => undefined,
                () => undefined,
            );
            return asked;
        },
        close: () => client.end(),
        line: answered,
        negotiated: () => negotiated,
        open: async (type) => {
            try {
                (
                    await (type === 'direct-tcpip' ? forwarded(client) : opened(client, type))
                ).close();
                return 'opened';
            } catch (error) {
                return (error as ChannelError).reason ?? -1;
            }
        },
    };
};

export const pinned = (fingerprint: string): boolean =>
    fingerprint.startsWith('SHA256:') && fingerprint.length === 'SHA256:'.length + 43;

// value: the words of a command as one line a POSIX shell reads back into the same words (`guest.go:122-136`).
export const quoted = (words: readonly string[]): string => {
    if (words.length === 0) {
        throw new Error('an empty command runs nothing');
    }
    return words
        .map((word, index) => {
            if (word.includes('\0')) {
                throw new Error(
                    `the word ${index} of the command holds a NUL, which no shell carries`,
                );
            }
            return `'${word.replaceAll("'", String.raw`'\''`)}'`;
        })
        .join(' ');
};

export interface Ran {
    errors: string;
    exit: number;
    output: string;
}

export interface Shell {
    readonly close: () => void;
    readonly negotiated: () => Negotiated | undefined;
    readonly run: (
        words: readonly string[],
        input: Buffer,
        most: number,
        cut?: AbortSignal,
    ) => Promise<Ran>;
}

const bounded = (most: number): { add: (chunk: Buffer) => void; kept: () => Buffer } => {
    const parts: Buffer[] = [];
    let size = 0;
    return {
        add: (chunk) => {
            const room = most - size;
            if (room > 0) {
                const part = chunk.subarray(0, room);
                parts.push(part);
                size += part.length;
            }
        },
        kept: () => Buffer.concat(parts),
    };
};

const ran = (
    client: Client,
    words: readonly string[],
    input: Buffer,
    most: number,
    cut?: AbortSignal,
): Promise<Ran> =>
    new Promise((resolve, reject) => {
        client.exec(quoted(words), (error, channel) => {
            if (error) {
                reject(error);
                return;
            }
            const output = bounded(most);
            const errors = bounded(most);
            let exit = -1;
            const said = (): Ran => ({
                errors: errors.kept().toString(),
                exit,
                output: output.kept().toString(),
            });
            channel.on('data', (chunk: Buffer) => output.add(chunk));
            channel.stderr.on('data', (chunk: Buffer) => errors.add(chunk));
            channel.on('exit', (code: null | number) => {
                exit = code ?? -1;
            });
            channel.on('close', () => resolve(said()));
            cut?.addEventListener('abort', () => {
                channel.signal('KILL');
                channel.close();
                reject(Object.assign(new Error('cut by its context'), { ran: said() }));
            });
            channel.end(input);
        });
    });

// invariant: a guest is dialed only under the host key pinned for it (`guest.go:31-67`): an ed25519 key with the
// print pinned, or the handshake is refused before this Mac's key signs; no print pinned dials nothing; the login is
// the device key alone, as the user named.
export const guest = async (
    target: { host: string; port: number } | { sock: Duplex },
    key: DeviceKey,
    user: string,
    fingerprint: string,
): Promise<Shell> => {
    if (!pinned(fingerprint)) {
        throw new Error('no host key is pinned for the guest, so it is never dialed');
    }
    const client = new Client();
    const negotiated = await connected(client, {
        ...target,
        algorithms: linkAlgorithms(goLink.guestHostKey),
        authHandler: [{ agent: new Enclave(key), type: 'agent', username: user }],
        hostVerifier: (blob) =>
            typeOf(blob) === 'ssh-ed25519' && fingerprintOf(blob) === fingerprint,
        readyTimeout: handshake,
        username: user,
    });
    return {
        close: () => client.end(),
        negotiated: () => negotiated,
        run: (words, input, most, cut) => ran(client, words, input, most, cut),
    };
};
