import type { Duplex } from 'node:stream';
import { Server } from 'ssh2';
import type { Channel, Connection, OtherContext, PublicKeyContext } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Row } from '../../../../device/contract/device.ts';
import { agreed, algorithms, broke, hostKeyOf, parsedOf, signer, signing } from './key.ts';
import type { Key } from './key.ts';
import { lineOf, typeOf } from './ssh.ts';
import { askChallenge, askGreet, askSend, channelType, handshake, read, writeReply } from './wire.ts';
import type { Reply } from './wire.ts';

// value: the door of this Mac as ssh answers it: its device key, the book's answer to a key, and the link's own door,
// the challenge, the hello and each frame, each asked under the key ssh proved; who is told what broke while it
// answered a connection, none for a door that says nothing; and what runs `cut` once `after` is spent, with the stop
// that disarms it: the system's timer when none, and a proof's own, which no real clock waits on.
export type Door = {
    readonly after?: ((after: number, cut: () => void) => () => void) | undefined;
    readonly broke?: ((error: Error) => void) | undefined;
    readonly challenge?: ((context: Context, line: string) => Promise<Uint8Array>) | undefined;
    readonly greet?:
        | ((context: Context, line: string, greeting: Uint8Array) => Promise<Uint8Array>)
        | undefined;
    readonly key: Key;
    readonly recognize: (context: Context, line: string) => Promise<Row>;
    readonly serve?: ((context: Context, line: string, frame: Uint8Array) => Promise<Uint8Array>) | undefined;
};

// value: the protocol line the door answers with, `SSH-2.0-spwn`, naming no version a scanner could match.
const version = 'spwn';
// value: the keys a dialer may try on one connection, and the requests of any kind before the door hangs up.
const tries = 2;
const attempts = 128;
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

type Judged = { failures: number; line: string; nones: number; queries: number; seen: number };

// invariant: a key is judged each time the door is about to trust it: when it is offered, once its signature is
// verified, and once the handshake is over. Each judgement asks the book again and keeps nothing: what it answers is
// that key's own line or its refusal, so a dialer that asks about a key of the book it cannot sign for, then signs
// with another, is that other key or nobody. Who asks is read from what ssh proved, never from a word the dialer sent.
async function trusted(door: Door, context: Context, blob: Buffer, algo: string): Promise<string | undefined> {
    if (algo !== signing()[0] || typeOf(blob) !== signing()[0]) {
        return undefined;
    }
    const line = lineOf(blob);
    try {
        await door.recognize(context, line);
        return line;
    } catch {
        return undefined;
    }
}

// value: a refusal answered, unless it is the one that spends the tries: x/crypto then hangs up without the last
// failure message (`ssh/server.go:1018-1030`), and so does the door.
function goesOn(judged: Judged, asked: OtherContext | PublicKeyContext): boolean {
    const on = judged.failures < tries && judged.seen < attempts;
    if (on) {
        asked.reject(['publickey']);
    }
    return on;
}

// invariant: the Go door's `MaxAuthTries` 2 as x/crypto counts it (`ssh/server.go:665-1030` at v0.59.0): the first
// `none` is free, a key offered and refused costs nothing for its first two, a signature refused costs one, and the
// door hangs up at two; 128 requests of any kind end it too.
async function judge(
    door: Door,
    context: Context,
    judged: Judged,
    asked: OtherContext | PublicKeyContext,
): Promise<boolean> {
    judged.seen += 1;
    if (asked.method !== 'publickey') {
        judged.nones += asked.method === 'none' ? 1 : 0;
        judged.failures += asked.method === 'none' && judged.nones === 1 && judged.failures === 0 ? 0 : 1;
        return goesOn(judged, asked);
    }
    const line = await trusted(door, context, asked.key.data, asked.key.algo);
    if (asked.signature === undefined || asked.blob === undefined) {
        if (line !== undefined) {
            asked.accept();
            return true;
        }
        judged.queries += 1;
        judged.failures += judged.queries <= tries ? 0 : 1;
        return goesOn(judged, asked);
    }
    const parsed = line === undefined ? undefined : parsedOf(line);
    if (line !== undefined && parsed?.verify(asked.blob, asked.signature, asked.hashAlgo) === true) {
        judged.line = line;
        asked.accept();
        return true;
    }
    judged.failures += 1;
    return goesOn(judged, asked);
}

async function answered(door: Door, context: Context, op: number, line: string, body: Buffer): Promise<Reply | undefined> {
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
        for await (const { body, op } of read(channel)) {
            const reply = await answered(door, context, op, line, body);
            if (reply === undefined) {
                break;
            }
            channel.write(writeReply(reply));
        }
    } catch (error) {
        door.broke?.(new Error(`${broke}: ${error instanceof Error ? error.message : String(error)}`));
    }
    channel.close();
}

type Ended = (error: Error | undefined) => void;

function welcome(door: Door, context: Context, connection: Connection, socket: Duplex, ended: Ended): void {
    const judged: Judged = { failures: 0, line: '', nones: 0, queries: 0, seen: 0 };
    let proved = '';
    connection.on('handshake', (negotiated) => {
        if (!agreed(negotiated, signing())) {
            ended(new Error(`the link negotiated what its lists do not allow: ${JSON.stringify(negotiated)}`));
            socket.destroy();
        }
    });
    connection.on('authentication', (asked) => {
        judge(door, context, judged, asked).then(
            (on) => {
                if (!on) {
                    connection.end();
                    socket.destroy();
                }
            },
            () => {
                socket.destroy();
            },
        );
    });
    connection.on('ready', () => {
        door.recognize(context, judged.line).then(
            () => {
                proved = judged.line;
            },
            (error: unknown) => {
                ended(error instanceof Error ? error : new Error(String(error)));
                socket.destroy();
            },
        );
    });
    connection.on('channel', (type, accept, refuse) => {
        if (type !== channelType) {
            refuse(unknownChannelType);
            return;
        }
        if (proved === '') {
            refuse(prohibited);
            return;
        }
        void carry(door, context, proved, accept());
    });
    connection.on('request', (_accept, reject) => {
        reject?.();
    });
    connection.on('error', (error) => {
        ended(error);
    });
}

// invariant: one connection is answered: both keys are proved within the handshake's time or it is closed; then the
// one channel `link@spwn` is opened to the key proved and the book recognized again, every other channel is refused as
// unknown, a `link@spwn` asked before that is refused, every request answered no, and each ask on it is handed to the
// link under the key ssh proved. The connection ends with the context. What breaks while the door answers ends that
// connection alone and is told; the door answers the next. It answers once the connection is closed: nothing when
// both keys were proved, the reason when they were not.
export async function answer(door: Door, context: Context, stream: Duplex): Promise<void> {
    const own = await signer(context, door.key, door.broke);
    const host = hostKeyOf(own);
    await new Promise<void>((resolve, reject) => {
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
        const server = new Server({ algorithms: algorithms(signing()), hostKeys: [{ key: host }], ident: version });
        server.on('connection', (connection) => {
            connection.on('ready', () => {
                ready = true;
                disarm();
            });
            welcome(door, context, connection, stream, ended);
        });
        stream.on('error', (error: Error) => {
            ended(error);
        });
        stream.on('close', () => {
            disarm();
            context.signal.removeEventListener('abort', cut);
            if (ready) {
                resolve();
                return;
            }
            reject(failed ?? new Error('the connection ended before both keys were proved'));
        });
        try {
            server.injectSocket(stream);
        } catch (error) {
            const cause = new Error(`${broke}: ${error instanceof Error ? error.message : String(error)}`);
            door.broke?.(cause);
            ended(cause);
            cut();
        }
    });
}
