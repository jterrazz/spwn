import type { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Channel, ChannelError, ClientConfig, Dialer } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { UnansweredError } from '../../application/gateway/transport.ts';
import type { Transport } from '../../application/gateway/transport.ts';
import { guarded } from './guarded.ts';
import type { Brings, Given, Time } from './guarded.ts';
import { agreed, algorithms, Enclave, signer, signing } from './key.ts';
import type { Key } from './key.ts';
import { asking, Life, usual } from './life.ts';
import type { Pulse } from './life.ts';
import { fingerprintOf, lineOf, typeOf } from './ssh.ts';
import {
    askChallenge,
    askGreet,
    askSend,
    askStop,
    channelType,
    handshake,
    read,
    readReply,
    write,
} from './wire.ts';
import type { Message } from './wire.ts';

// value: what a dial that failed says, worded as x/crypto words it, since the link's sentences and tests read it so.
function handshakeFailed(error: unknown): Error {
    const said = error instanceof Error ? error.message : String(error);
    const level = error instanceof Error && 'level' in error ? error.level : undefined;
    return new Error(
        level === 'client-authentication'
            ? `ssh: handshake failed: ssh: unable to authenticate: ${said}`
            : `ssh: handshake failed: ${said}`,
    );
}

// invariant: a client of the link is connected within the handshake's limit, both keys proved, on the tuple its lists
// allow, or refused with what failed; the context ends it at any time. Its guard stands before its first byte is read.
export async function connected(
    context: Context,
    client: Dialer,
    config: ClientConfig & {
        readonly brings?: Brings | undefined;
        readonly sock: Duplex;
        readonly time?: Time | undefined;
    },
    refused: () => Error | undefined,
): Promise<Given> {
    return await new Promise((resolve, reject) => {
        const cut = (): void => {
            client.end();
            reject(handshakeFailed(new Error('the context ended')));
        };
        if (context.signal.aborted) {
            cut();
            return;
        }
        context.signal.addEventListener('abort', cut, { once: true });
        client.on('handshake', (negotiated) => {
            if (!agreed(negotiated, config.algorithms.serverHostKey)) {
                client.end();
                reject(
                    new Error(
                        `the link negotiated what its lists do not allow: ${JSON.stringify(negotiated)}`,
                    ),
                );
            }
        });
        client.on('error', (error) => {
            context.signal.removeEventListener('abort', cut);
            reject(refused() ?? handshakeFailed(error));
        });
        client.on('close', () => {
            reject(refused() ?? handshakeFailed(new Error('the connection closed')));
        });
        client.connect(config);
        const given = guarded(client, config.sock, config.brings, config.time);
        client.on('ready', () => {
            context.signal.removeEventListener('abort', cut);
            resolve(given);
        });
    });
}

// value: a channel of the type named, opened by the client, or the far end's reason it refused.
export async function opened(client: Dialer, type: string): Promise<Channel> {
    return await new Promise((resolve, reject) => {
        const settle = (error: ChannelError | undefined, channel: Channel): void => {
            if (error === undefined) {
                resolve(channel);
                return;
            }
            reject(error);
        };
        if (type === 'direct-tcpip') {
            client.forwardOut('127.0.0.1', 1, '127.0.0.1', 2, settle);
            return;
        }
        client.channel(type, settle);
    });
}

// value: the way to one far Mac's door, once both keys are proved: the line of the key that answered, and the one
// channel every ask of the link takes, one ask at a time; `conn` is the connection under it.
export class Way implements Transport {
    readonly conn: Dialer;
    readonly line: string;
    readonly #channel: Channel;
    readonly #life: Life;
    readonly #replies: AsyncGenerator<Message>;
    #queue: Promise<undefined> = Promise.resolve(undefined);

    constructor(
        { conn, life }: { readonly conn: Dialer; readonly life: Life },
        line: string,
        channel: Channel,
    ) {
        this.conn = conn;
        this.line = line;
        this.#life = life;
        this.#channel = channel;
        this.#replies = read(channel);
    }

    // invariant: one ask at a time: each waits for the one before it to end, answered or not, then writes its own.
    async #ask(context: Context, op: number, body: Uint8Array): Promise<Uint8Array> {
        const before = this.#queue;
        const done = Promise.withResolvers<undefined>();
        this.#queue = done.promise;
        await before;
        const cut = (): void => {
            this.conn.end();
        };
        context.signal.addEventListener('abort', cut, { once: true });
        try {
            if (context.signal.aborted) {
                cut();
                throw new Error('the context ended');
            }
            this.#channel.write(write(op, body));
            return await this.#replied(context);
        } finally {
            context.signal.removeEventListener('abort', cut);
            done.resolve(undefined);
        }
    }

    async #replied(context: Context): Promise<Uint8Array> {
        const next = await this.#answer();
        if (next.done === true) {
            throw new UnansweredError(
                context.signal.aborted
                    ? 'the context ended before a reply'
                    : (this.#life.why()?.message ?? 'the channel ended before a reply'),
            );
        }
        const reply = readReply(next.value);
        if ((reply.body === undefined || reply.body.length === 0) && reply.refused !== undefined) {
            throw new Error(reply.refused);
        }
        return reply.body ?? new Uint8Array();
    }

    // value: the next reply, or what broke the channel while one was waited for, which leaves the ask unanswered.
    async #answer(): Promise<IteratorResult<Message>> {
        try {
            return await this.#replies.next();
        } catch (error) {
            const said = error instanceof Error ? error.message : String(error);
            throw new UnansweredError(this.#life.why()?.message ?? said);
        }
    }

    async challenge(context: Context): Promise<Uint8Array> {
        return await this.#ask(context, askChallenge, new Uint8Array());
    }

    // invariant: the far door answers its own hello even when it refuses the link; each side reaches the verdict alone.
    async greet(context: Context, greeting: Uint8Array): Promise<Uint8Array> {
        return await this.#ask(context, askGreet, greeting);
    }

    async send(context: Context, frame: Uint8Array): Promise<Uint8Array> {
        return await this.#ask(context, askSend, frame);
    }

    // invariant: a stop does not wait for the ask it stops: it is written behind it, and its reply is the one after. One
    // whose context ends first closes the connection, since its reply would be read as the next ask's.
    async stop(context: Context, frame: Uint8Array): Promise<Uint8Array> {
        const cut = (): void => {
            this.conn.end();
        };
        context.signal.addEventListener('abort', cut, { once: true });
        try {
            this.#channel.write(write(askStop, frame));
            return await this.#replied(context);
        } finally {
            context.signal.removeEventListener('abort', cut);
        }
    }

    close(): void {
        this.conn.end();
        this.#life.leave();
    }
}

// invariant: a Mac is dialed only to the key this Mac paired: the key that answers must be a P-256 key with the
// fingerprint the book holds for the device dialed, or the dial is refused before this Mac's key signs anything; the
// dialer proves its own device key, as `spwn`, and opens the one channel `link@spwn`. No agent of the owner is asked:
// the one key offered is the device key handed.
async function dialed(
    context: Context,
    stream: Duplex,
    key: Key,
    { fingerprint, pulse }: { readonly fingerprint: string; readonly pulse: Pulse },
): Promise<Way> {
    let own;
    try {
        own = await signer(context, key);
    } catch (error) {
        stream.destroy();
        throw error;
    }
    const client = new Client();
    const agent = new Enclave(own);
    let answered = '';
    let other = false;
    try {
        await connected(
            context,
            client,
            {
                ...asking(pulse),
                algorithms: algorithms(signing()),
                authHandler: [{ agent, type: 'agent', username: 'spwn' }],
                hostVerifier: (blob) => {
                    if (typeOf(blob) !== signing()[0] || fingerprintOf(blob) !== fingerprint) {
                        other = true;
                        return false;
                    }
                    answered = lineOf(blob);
                    return true;
                },
                readyTimeout: handshake,
                sock: stream,
                username: 'spwn',
            },
            () =>
                other
                    ? new Error(
                          'the Mac that answered holds another key than the one this Mac paired',
                      )
                    : undefined,
        );
        const life = new Life(stream, 'the Mac', pulse);
        return new Way({ conn: client, life }, answered, await opened(client, channelType));
    } catch (error) {
        client.end();
        stream.destroy();
        throw error;
    } finally {
        await agent.settled();
    }
}

// value: the dial of a far Mac's door under the sign of life handed.
export function dialing(
    pulse: Pulse,
): (context: Context, stream: Duplex, key: Key, fingerprint: string) => Promise<Way> {
    return async (context, stream, key, fingerprint) =>
        await dialed(context, stream, key, { fingerprint, pulse });
}

export const dial = dialing(usual);
