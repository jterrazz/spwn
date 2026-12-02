import type { Duplex } from 'node:stream';
import { Server } from 'ssh2';
import type { Channel, Connection, OtherContext, PublicKeyContext } from 'ssh2';

import type { DeviceKey } from './enclave.ts';
import {
    attempts,
    channelType,
    frames,
    goLink,
    handshake,
    hostKeyOf,
    linkAlgorithms,
    parsed,
    replyBytes,
    tries,
    unknownChannelType,
    version,
} from './link.ts';
import type { Reply } from './link.ts';
import { start } from './tasks.ts';
import { lineOf, typeOf } from './wire.ts';

export interface DoorTerms {
    readonly key: DeviceKey;
    readonly limit?: number;
    readonly recognize: (line: string) => boolean;
    readonly serve: (line: string, op: number, body: Buffer) => Reply | undefined;
    readonly told?: (what: string) => void;
}

interface Judged {
    failures: number;
    line: string;
    nones: number;
    queries: number;
    seen: number;
}

const carry = async (terms: DoorTerms, line: string, channel: Channel): Promise<void> => {
    try {
        for await (const { body, op } of frames(channel)) {
            const reply = terms.serve(line, op, body);
            if (reply === undefined) {
                break;
            }
            channel.write(replyBytes(reply));
        }
    } catch {
        channel.destroy();
    }
    channel.close();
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

const judgeOther = (judged: Judged, context: OtherContext): boolean => {
    judged.nones += context.method === 'none' ? 1 : 0;
    const free = context.method === 'none' && judged.nones === 1 && judged.failures === 0;
    judged.failures += free ? 0 : 1;
    return refused(judged, context);
};

const judgeKey = (terms: DoorTerms, judged: Judged, context: PublicKeyContext): boolean => {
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
    if (verified) {
        judged.line = line;
        context.accept();
        return true;
    }
    judged.failures += 1;
    return refused(judged, context);
};

// invariant: the Go door's `MaxAuthTries` 2 as x/crypto counts it (`ssh/server.go:665-1030` at v0.59.0): the first
// `none` is free, a key offered and refused costs nothing for its first two, a signature refused costs one, and the
// door hangs up at two; 128 requests of any kind end it too.
const judge = (
    terms: DoorTerms,
    judged: Judged,
    context: OtherContext | PublicKeyContext,
): boolean => {
    judged.seen += 1;
    return context.method === 'publickey'
        ? judgeKey(terms, judged, context)
        : judgeOther(judged, context);
};

const welcome = (
    terms: DoorTerms,
    connection: Connection,
    socket: Duplex,
    done: (said: string) => void,
): void => {
    const judged: Judged = { failures: 0, line: '', nones: 0, queries: 0, seen: 0 };
    connection.on('handshake', (negotiated) => {
        terms.told?.(`negotiated ${JSON.stringify(negotiated)}`);
    });
    connection.on('authentication', (context) => {
        if (!judge(terms, judged, context)) {
            terms.told?.('hung up: too many authentication failures');
            connection.end();
            setTimeout(() => {
                socket.destroy();
            }, 100);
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
        start(carry(terms, judged.line, accept()));
    });
    connection.on('request', (_accept, reject) => {
        reject?.();
    });
    connection.on('error', (error) => {
        done(`error: ${error.message}`);
    });
    connection.on('close', () => {
        done('closed');
    });
};

// invariant: one connection is answered as the Go door answers it (`door.go:88-139`): the protocol line
// `SSH-2.0-spwn`; both keys proved within the handshake's limit, or the socket is destroyed; the one channel
// `link@spwn` opened, every other type refused as unknown, every global request refused.
export const answer = async (terms: DoorTerms, socket: Duplex): Promise<string> =>
    await new Promise((resolve) => {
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
            connection.on('ready', () => {
                clearTimeout(late);
            });
            welcome(terms, connection, socket, done);
        });
        socket.on('close', () => {
            done('closed');
        });
        server.injectSocket(socket);
    });
