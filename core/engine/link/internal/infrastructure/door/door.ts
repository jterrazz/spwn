import type { Duplex } from 'node:stream';
import { Server } from 'ssh2';
import type {
    Channel,
    Connection,
    Listener,
    OtherContext,
    ParsedKey,
    PublicKeyContext,
} from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { judge } from './judge.ts';
import type { Judged, Recognize } from './judge.ts';
import { agreed, algorithms, broke, hostKeyOf, signer, signing } from './key.ts';
import type { Key } from './key.ts';
import { Started } from './started.ts';
import {
    askChallenge,
    askGreet,
    askSend,
    channelType,
    handshake,
    read,
    writeReply,
} from './wire.ts';
import type { Message, Reply } from './wire.ts';

// value: the door of this Mac as ssh answers it: its device key, the book's answer to a key, and the link's own door,
// the challenge, the hello and each frame, each asked under the key ssh proved; who is told what broke while it
// answered a connection, none for a door that says nothing; who reads the library's own account of each handshake,
// none outside a proof; and what runs `cut` once `after` is spent, with the stop
// that disarms it: the system's timer when none, and a proof's own, which no real clock waits on.
export type Door = {
    readonly after?: ((after: number, cut: () => void) => () => void) | undefined;
    readonly broke?: ((error: Error) => void) | undefined;
    readonly challenge?: ((context: Context, line: string) => Promise<Uint8Array>) | undefined;
    readonly debug?: ((line: string) => void) | undefined;
    readonly greet?:
        | ((context: Context, line: string, greeting: Uint8Array) => Promise<Uint8Array>)
        | undefined;
    readonly key: Key;
    readonly recognize: Recognize;
    readonly serve?:
        | ((context: Context, line: string, frame: Uint8Array) => Promise<Uint8Array>)
        | undefined;
};

// value: the protocol line the door answers with, `SSH-2.0-spwn`, naming no version a scanner could match.
const version = 'spwn';
// value: ssh's reasons a channel is refused: prohibited, and a type unknown.
const prohibited = 1;
const unknownChannelType = 3;

function late(door: Door, cut: () => void): () => void {
    if (door.after !== undefined) {
        return door.after(handshake, cut);
    }
    const timer = setTimeout(cut, handshake);
    return () => {
        clearTimeout(timer);
    };
}

async function answered(
    door: Door,
    context: Context,
    line: string,
    message: Message,
): Promise<Reply | undefined> {
    const { body, op } = message;
    const ask = async (): Promise<Uint8Array> => {
        if (op === askChallenge && door.challenge !== undefined) {
            return await door.challenge(context, line);
        }
        if (op === askGreet && door.greet !== undefined) {
            return await door.greet(context, line, body);
        }
        if (op === askSend && door.serve !== undefined) {
            return await door.serve(context, line, body);
        }
        throw new Error('the door answers no such ask');
    };
    if (op !== askChallenge && op !== askGreet && op !== askSend) {
        return undefined;
    }
    try {
        return { body: await ask() };
    } catch (error) {
        return { refused: error instanceof Error ? error.message : String(error) };
    }
}

// invariant: the asks of one channel are answered in the order they came, each under the key ssh proved; a message
// the door cannot read ends the channel, and so does what breaks while it answers, which is told.
async function carry(door: Door, context: Context, line: string, channel: Channel): Promise<void> {
    try {
        for await (const message of read(channel)) {
            const reply = await answered(door, context, line, message);
            if (reply === undefined) {
                break;
            }
            channel.write(writeReply(reply));
        }
    } catch (error) {
        door.broke?.(
            new Error(`${broke}: ${error instanceof Error ? error.message : String(error)}`),
        );
    }
    channel.close();
}

type Ended = (error: Error | undefined) => void;

// value: one connection the door answers: the door, its context, the stream under it, and who is told how it ended;
// `judged` counts its tries, and `proved` is the line of the key proved and recognized again, none before.
type Answering = {
    readonly context: Context;
    readonly door: Door;
    readonly ended: Ended;
    readonly judged: Judged;
    proved: string;
    readonly socket: Duplex;
    readonly started: Started;
};

async function authenticate(
    answering: Answering,
    connection: Connection,
    asked: OtherContext | PublicKeyContext,
): Promise<void> {
    const { context, door, judged, socket } = answering;
    let on: boolean;
    try {
        on = await judge(door.recognize, context, judged, asked);
    } catch {
        socket.destroy();
        return;
    }
    if (!on) {
        connection.end();
        socket.destroy();
    }
}

async function recognized(answering: Answering): Promise<void> {
    const { context, door, ended, judged, socket } = answering;
    try {
        await door.recognize(context, judged.line);
    } catch (error) {
        ended(error instanceof Error ? error : new Error(String(error)));
        socket.destroy();
        return;
    }
    answering.proved = judged.line;
}

function welcome(answering: Answering, connection: Connection): void {
    const { context, door, ended, socket } = answering;
    connection.on('handshake', (negotiated) => {
        if (!agreed(negotiated, signing())) {
            ended(
                new Error(
                    `the link negotiated what its lists do not allow: ${JSON.stringify(negotiated)}`,
                ),
            );
            socket.destroy();
        }
    });
    connection.on('authentication', (asked) => {
        answering.started.hold(authenticate(answering, connection, asked));
    });
    connection.on('ready', () => {
        answering.started.hold(recognized(answering));
    });
    connection.on('channel', (type, accept, refuse) => {
        if (type !== channelType) {
            refuse(unknownChannelType);
            return;
        }
        if (answering.proved === '') {
            refuse(prohibited);
            return;
        }
        answering.started.hold(carry(door, context, answering.proved, accept()));
    });
    connection.on('request', (_accept, reject) => {
        reject?.();
    });
    connection.on('error', (error) => {
        ended(error);
    });
}

// value: the ssh server of one connection, which says when both keys are proved.
function serverOf(answering: Answering, host: ParsedKey, ready: () => void): Listener {
    const { debug } = answering.door;
    const server = new Server({
        algorithms: algorithms(signing()),
        ...(debug === undefined ? {} : { debug }),
        hostKeys: [{ key: host }],
        ident: version,
    });
    server.on('connection', (connection) => {
        connection.on('ready', ready);
        welcome(answering, connection);
    });
    return server;
}

// invariant: one connection is answered: both keys are proved within the handshake's time or it is closed; then the
// one channel `link@spwn` is opened to the key proved and the book recognized again, every other channel is refused as
// unknown, a `link@spwn` asked before that is refused, every request answered no, and each ask on it is handed to the
// link under the key ssh proved. The connection ends with the context. What breaks while the door answers ends that
// connection alone and is told; the door answers the next. It answers once the connection is closed: nothing when
// both keys were proved, the reason when they were not, once all it started on that connection settled.
export async function answer(door: Door, context: Context, stream: Duplex): Promise<void> {
    const own = await signer(context, door.key, door.broke);
    const host = hostKeyOf(own);
    const started = new Started();
    const failure = await new Promise<Error | undefined>((resolve) => {
        let ready = false;
        let failed: Error | undefined;
        const ended: Ended = (error) => {
            failed ??= error;
        };
        const cut = (): void => {
            stream.destroy();
        };
        context.signal.addEventListener('abort', cut, { once: true });
        const disarm = late(door, () => {
            ended(new Error('the handshake was not done within its time'));
            cut();
        });
        const judged = { failures: 0, line: '', nones: 0, queries: 0, seen: 0 };
        const answering = { context, door, ended, judged, proved: '', socket: stream, started };
        const server = serverOf(answering, host, () => {
            ready = true;
            disarm();
        });
        stream.on('error', (error: Error) => {
            ended(error);
        });
        stream.on('close', () => {
            disarm();
            context.signal.removeEventListener('abort', cut);
            resolve(
                ready
                    ? undefined
                    : (failed ?? new Error('the connection ended before both keys were proved')),
            );
        });
        try {
            server.injectSocket(stream);
        } catch (error) {
            const cause = new Error(
                `${broke}: ${error instanceof Error ? error.message : String(error)}`,
            );
            door.broke?.(cause);
            ended(cause);
            cut();
        }
    });
    await started.settled();
    if (failure !== undefined) {
        throw failure;
    }
}
