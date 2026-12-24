import type { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Channel, Dialer } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { connected } from './dial.ts';
import { algorithms, Enclave, signer } from './key.ts';
import type { Key } from './key.ts';
import { asking, Life, usual } from './life.ts';
import type { Pulse } from './life.ts';
import { reach } from './network.ts';
import { bounded, CutError } from './ran.ts';
import type { Ran } from './ran.ts';
import { bufferOf, fingerprintOf, typeOf } from './ssh.ts';
import { handshake } from './wire.ts';

// value: the one host key type a guest is pinned by: the ed25519 key its lockdown makes and prints.
export function guestHostKeys(): readonly string[] {
    return ['ssh-ed25519'];
}

// value: who a guest is logged in as, the print of the host key pinned for it, and the sign of life asked of it, the
// usual one when none is given.
export type Login = {
    readonly fingerprint: string;
    readonly pulse?: Pulse;
    readonly user: string;
};

// value: whether a print pins a guest's host key: one of the SHA-256 form ssh writes, and never none.
export function pinned(fingerprint: string): void {
    if (!fingerprint.startsWith('SHA256:') || fingerprint.length !== 'SHA256:'.length + 43) {
        throw new Error('no host key is pinned for the guest, so it is never dialed');
    }
}

// value: the words of a command as one line a POSIX shell reads back into the same words: each word in single
// quotes, a quote inside it closed, escaped and opened again.
export function quoted(words: readonly string[]): string {
    if (words.length === 0) {
        throw new Error('an empty command runs nothing');
    }
    return words
        .map((word, index) => {
            if (word.includes('\0')) {
                throw new Error(
                    `the word ${String(index)} of the command holds a NUL, which no shell carries`,
                );
            }
            return `'${word.replaceAll("'", String.raw`'\''`)}'`;
        })
        .join(' ');
}

// value: what a command is handed on its input: bytes, or bytes that come in parts.
export type Input = AsyncIterable<Uint8Array> | Uint8Array;

function viewed(bytes: Uint8Array): Buffer {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// invariant: parts are written one at a time, the next one read only once the channel took the last, so an input of any
// size fills no memory; a channel that closed is handed nothing more, and an input that fails before its end is told to
// `failed`, its end never said to the command.
async function handed(channel: Channel, input: Input, failed: (why: Error) => void): Promise<void> {
    if (input instanceof Uint8Array) {
        channel.end(viewed(input));
        return;
    }
    const closed = Promise.withResolvers<true>();
    let over = false;
    channel.once('close', () => {
        over = true;
        closed.resolve(true);
    });
    try {
        for await (const part of input) {
            if (over) {
                return;
            }
            if (!channel.write(viewed(part))) {
                const drained = Promise.withResolvers<true>();
                channel.once('drain', () => {
                    drained.resolve(true);
                });
                await Promise.race([drained.promise, closed.promise]);
            }
        }
        channel.end();
    } catch (error) {
        failed(error instanceof Error ? error : new Error(String(error)));
    }
}

// value: what a command prints and how it ends, told once: its answer, or why it has none. It listens in the turn the
// channel opened in, so nothing said at once is missed.
function heard(
    context: Context,
    channel: Channel,
    {
        broken,
        ended,
        most,
        told,
    }: {
        readonly broken: () => Error | undefined;
        readonly ended: (channel: Channel, why: Error) => void;
        readonly most: number;
        readonly told: PromiseWithResolvers<Ran>;
    },
): void {
    const output = bounded(most);
    const errors = bounded(most);
    let exit: number | undefined;
    const said = (): Ran => ({
        errors: errors.kept().toString(),
        exit: exit ?? -1,
        output: output.kept(),
    });
    const cut = (): void => {
        ended(channel, new CutError(said()));
    };
    context.signal.addEventListener('abort', cut, { once: true });
    channel.on('data', (chunk: unknown) => {
        if (output.over()) {
            return;
        }
        output.add(bufferOf(chunk));
        if (output.over()) {
            ended(channel, new Error(`the command printed more than ${String(most)} bytes`));
        }
    });
    channel.stderr.on('data', (chunk: unknown) => {
        errors.add(bufferOf(chunk));
    });
    channel.on('exit', (code: null | number) => {
        exit = code ?? -1;
    });
    channel.on('close', () => {
        context.signal.removeEventListener('abort', cut);
        if (exit === undefined) {
            told.reject(
                broken() ?? new Error('the connection closed before the command said it ended'),
            );
            return;
        }
        told.resolve(said());
    });
    if (context.signal.aborted) {
        cut();
    }
}

// value: a guest's own sshd, reached under the host key pinned for it, which runs one command at a time.
export class Shell {
    readonly #client: Dialer;
    readonly #life: Life | undefined;

    constructor(client: Dialer, life?: Life) {
        this.#client = client;
        this.#life = life;
    }

    // invariant: a command reaches the guest as its words, each quoted whole for the shell sshd hands it to, so no
    // word is read as more than one, as an option of the shell, or as a second command; a word holding a NUL and an
    // empty command are refused before anything is sent. Its output is the very bytes it wrote, whole or refused: one past
    // `most` bytes is refused and its command killed, and one whose session closed before the guest said how the command
    // ended, as when the connection is cut, is refused too, never answered as if it had ended. Its words of error are
    // kept up to `most` bytes, the rest dropped. Its input reaches the channel as the very bytes handed, never copied,
    // since a program written into a machine is a hundred megabytes; one that comes in parts and fails before its end is
    // that failure, its command killed. A command cut by its context is sent a kill and its session closed, and the cut
    // is answered at once with what it printed before, never after the command chooses to end, nor after a guest that is
    // gone opens its session; one cut before it starts reaches no guest. A guest that stopped answering is said so, to
    // the command it was running and to each one asked after.
    async run(
        context: Context,
        words: readonly string[],
        stdin: Input,
        most: number,
    ): Promise<Ran> {
        const line = quoted(words);
        if (context.signal.aborted) {
            throw new CutError({ errors: '', exit: -1, output: new Uint8Array() });
        }
        const broken = (): Error | undefined => this.#life?.why();
        const gone = broken();
        if (gone !== undefined) {
            throw gone;
        }
        const told = Promise.withResolvers<Ran>();
        const unopened = (): void => {
            told.reject(new CutError({ errors: '', exit: -1, output: new Uint8Array() }));
        };
        context.signal.addEventListener('abort', unopened, { once: true });
        const opened = Promise.withResolvers<Channel>();
        const ended = (channel: Channel, why: Error): void => {
            told.reject(why);
            channel.signal('KILL');
            channel.close();
        };
        this.#client.exec(line, (error, channel) => {
            context.signal.removeEventListener('abort', unopened);
            if (error !== undefined) {
                told.reject(broken() ?? error);
                return;
            }
            heard(context, channel, { broken, ended, most, told });
            opened.resolve(channel);
        });
        const answered = async (): Promise<Ran> => {
            const channel = await opened.promise;
            await handed(channel, stdin, (why) => {
                ended(channel, why);
            });
            return await told.promise;
        };
        return await Promise.race([told.promise, answered()]);
    }

    close(): void {
        this.#client.end();
    }
}

// invariant: a guest is dialed only under the host key pinned for it: the key that answers must be an ed25519 key with
// the print pinned, or the dial is refused before this Mac's key signs anything; no print pinned dials nothing. The
// login is the device key of this Mac alone, as the user named: no agent of the owner, no password, nothing asked of a
// person.
export async function guest(
    context: Context,
    stream: Duplex,
    key: Key,
    login: Login,
): Promise<Shell> {
    const { fingerprint, pulse = usual, user } = login;
    let own;
    try {
        pinned(fingerprint);
        own = await signer(context, key);
    } catch (error) {
        stream.destroy();
        throw error;
    }
    const client = new Client();
    const agent = new Enclave(own);
    let other = false;
    try {
        await connected(
            context,
            client,
            {
                ...asking(pulse),
                algorithms: algorithms(guestHostKeys()),
                authHandler: [{ agent, type: 'agent', username: user }],
                hostVerifier: (blob) => {
                    other =
                        typeOf(blob) !== guestHostKeys()[0] || fingerprintOf(blob) !== fingerprint;
                    return !other;
                },
                readyTimeout: handshake,
                sock: stream,
                username: user,
            },
            () =>
                other
                    ? new Error(
                          'the guest answered with another host key than the one pinned for it',
                      )
                    : undefined,
        );
    } catch (error) {
        client.end();
        stream.destroy();
        throw error;
    } finally {
        await agent.settled();
    }
    return new Shell(client, new Life(stream, 'the machine', pulse));
}

// invariant: a guest at an address of the network is dialed as `guest` dials one, and a print that pins nothing
// connects to nothing.
export async function reachGuest(
    context: Context,
    address: string,
    key: Key,
    login: Login,
): Promise<Shell> {
    pinned(login.fingerprint);
    return await guest(context, await reach(context, address), key, login);
}
