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
import { carry } from './carried.ts';
import type { Serving } from './carried.ts';
import { guarded } from './guarded.ts';
import { judge } from './judge.ts';
import type { Judged, Recognize } from './judge.ts';
import { agreed, algorithms, broke, hostKeyOf, signer, signing, strict } from './key.ts';
import type { Key } from './key.ts';
import { asking, Life, usual } from './life.ts';
import type { Pulse } from './life.ts';
import { Started } from './started.ts';
import { channelType, handshake } from './wire.ts';

// value: the door of this Mac as ssh answers it: its device key, the book's answer to a key, and the link's own door,
// the challenge, the hello and each frame, each asked under the key ssh proved; who is told what broke while it
// answered a connection, none for a door that says nothing; and what runs `cut` once `after` is spent, with the stop
// that disarms it: the system's timer when none, and a proof's own, which no real clock waits on; and the sign of life
// asked of a dialer once its key is proved.
export type Door = Serving & {
    readonly after?: ((after: number, cut: () => void) => () => void) | undefined;
    readonly key: Key;
    readonly pulse?: Pulse;
    readonly recognize: Recognize;
};

// value: the protocol line the door answers with, `SSH-2.0-spwn`, naming no version a scanner could match.
const version = 'spwn';
// value: ssh's reason a channel is refused for a type unknown.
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

type Ended = (error: Error | undefined) => void;

// value: one connection the door answers: the door, its context, the stream under it, and who is told how it ended;
// `connection` is ssh2's once it is made, `judged` counts its tries, and `recognition` is the book's second answer
// about the key proved: the line of that key once the book recognized it again, none before or when it did not.
type Answering = {
    connection: Connection | undefined;
    readonly context: Context;
    readonly door: Door;
    readonly ended: Ended;
    readonly judged: Judged;
    recognition: Promise<string | undefined>;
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

async function recognized(answering: Answering): Promise<string | undefined> {
    const { context, door, ended, judged, socket } = answering;
    try {
        await door.recognize(context, judged.line);
    } catch (error) {
        ended(error instanceof Error ? error : new Error(String(error)));
        socket.destroy();
        return undefined;
    }
    return judged.line;
}

// invariant: a channel asked of the link waits for the book's second answer, as the Go door recognizes before it opens
// anything, then is accepted to the key the book recognized again, the one line that answer gives; a book that did not
// recognize it gives none, has ended the connection, and nothing is opened.
async function opening(answering: Answering, accept: () => Channel): Promise<void> {
    const proved = await answering.recognition;
    if (proved === undefined) {
        return;
    }
    await carry(answering.door, answering.context, proved, accept());
}

function answeringOf(parts: Omit<Answering, 'connection' | 'judged' | 'recognition'>): Answering {
    const judged = { failures: 0, line: '', nones: 0, queries: 0, seen: 0 };
    return { ...parts, connection: undefined, judged, recognition: Promise.resolve(undefined) };
}

// invariant: the door's key signs the key exchange only for a peer whose KEXINIT asked for the strict key exchange: a
// peer that did not is refused before the device key is asked anything, and told.
export function judgedBeforeSigning(
    answering: Pick<Answering, 'connection' | 'ended'>,
): () => void {
    return () => {
        const { connection } = answering;
        if (connection === undefined || !strict(connection)) {
            const cause = new Error('the peer did not ask for the strict key exchange');
            answering.ended(cause);
            throw cause;
        }
    };
}

function welcome(answering: Answering, connection: Connection): void {
    const { ended, socket } = answering;
    answering.connection = connection;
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
        const recognition = recognized(answering);
        answering.recognition = recognition;
        answering.started.hold(
            (async (): Promise<void> => {
                await recognition;
            })(),
        );
    });
    connection.on('channel', (type, accept, refuse) => {
        if (type !== channelType) {
            refuse(unknownChannelType);
            return;
        }
        answering.started.hold(opening(answering, accept));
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
    const server = new Server({
        algorithms: algorithms(signing()),
        hostKeys: [{ key: host }],
        ident: version,
        ...asking(answering.door.pulse ?? usual),
    });
    server.on('connection', (connection) => {
        guarded(connection, answering.socket);
        connection.on('ready', ready);
        welcome(answering, connection);
    });
    return server;
}

// invariant: one connection is answered: both keys are proved within the handshake's time or it is closed, and the
// device key signs the exchange only for a peer that asked for the strict one; then the
// one channel `link@spwn` is opened to the key proved and the book recognized again, every other channel is refused as
// unknown, a `link@spwn` asked while the book answers waits for it, every request answered no, and each ask on it is
// handed to the link under the key ssh proved. The connection ends with the context. What breaks while the door answers
// ends that connection alone and is told; the door answers the next. It answers once the connection is closed: nothing
// when it ended with no reason after both keys were proved, the reason otherwise, once all it started on that
// connection settled.
export async function answer(door: Door, context: Context, stream: Duplex): Promise<void> {
    const own = await signer(context, door.key, door.broke);
    const started = new Started();
    const failure = await new Promise<Error | undefined>((resolve) => {
        let ready = false;
        let failed: Error | undefined;
        let life: Life | undefined;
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
        const answering = answeringOf({ context, door, ended, socket: stream, started });
        const host = hostKeyOf(own, judgedBeforeSigning(answering));
        const server = serverOf(answering, host, () => {
            ready = true;
            disarm();
            life = new Life(stream, 'the Mac', door.pulse ?? usual);
        });
        stream.on('error', (error: Error) => {
            ended(error);
        });
        stream.on('close', () => {
            disarm();
            context.signal.removeEventListener('abort', cut);
            resolve(
                failed ??
                    life?.why() ??
                    (ready
                        ? undefined
                        : new Error('the connection ended before both keys were proved')),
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
