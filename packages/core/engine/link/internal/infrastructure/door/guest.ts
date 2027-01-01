import type { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Channel, Dialer } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Crossed } from './crossed.ts';
import { connected } from './dial.ts';
import type { Brings, Given, Time } from './guarded.ts';
import { handed } from './handed.ts';
import type { Input } from './handed.ts';
import { listening } from './inward.ts';
import type { Inward } from './inward.ts';
import { algorithms, Enclave, signer } from './key.ts';
import type { Key } from './key.ts';
import { asking, Life, usual } from './life.ts';
import type { Pulse } from './life.ts';
import { reach } from './network.ts';
import { paid } from './paid.ts';
import { bounded, CutError } from './ran.ts';
import type { Ran } from './ran.ts';
import { bufferOf, fingerprintOf, typeOf } from './ssh.ts';
import { handshake } from './wire.ts';

// value: the one host key type a guest is pinned by: the ed25519 key its lockdown makes and prints.
function guestHostKeys(): readonly string[] {
    return ['ssh-ed25519'];
}

// value: who a guest is logged in as, the print of the host key pinned for it, what the connection is for, a command
// when nothing is said, the sign of life asked of it, the usual one when none is given, and the time its reading is paid
// in, this program's own when none is given.
export type Login = {
    readonly brings?: Brings | undefined;
    readonly fingerprint: string;
    readonly pulse?: Pulse;
    readonly time?: Time;
    readonly user: string;
};

// value: whether a print pins a guest's host key: one of the SHA-256 form ssh writes, and never none.
function pinned(fingerprint: string): void {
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

// value: what a command prints and how it ends, told once: its answer, or why it has none. It listens in the turn the
// channel opened in, so nothing said at once is missed.
function heard(
    context: Context,
    channel: Channel,
    {
        broken,
        crossed,
        ended,
        most,
        told,
    }: {
        readonly broken: () => Error | undefined;
        readonly crossed: (bytes: number) => void;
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
        const part = bufferOf(chunk);
        crossed(part.length);
        output.add(part);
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

// value: a command no session was opened for, or that its guest refused: the library says neither.
const unstarted = 'it did not start the command: its connection closed, or its sshd refused it';

// value: a guest's own sshd, reached under the host key pinned for it, which runs one command at a time.
export class Shell {
    // value: settled once the connection is over, with why it was ended here, none when something else ended it.
    readonly gone: Promise<Error | undefined>;
    readonly #client: Dialer;
    readonly #crossed = new Crossed();
    readonly #given: Given | undefined;
    readonly #life: Life | undefined;

    constructor(client: Dialer, life?: Life, given?: Given) {
        this.#given = given;
        this.#client = client;
        this.#life = life;
        const { promise, resolve } = Promise.withResolvers<Error | undefined>();
        client.on('close', () => {
            resolve(life?.why());
        });
        this.gone = promise;
    }

    async inward(
        context: Context,
        path: string,
        take: (connection: Inward & Partial<Pick<Given, 'carries'>>) => void,
    ): Promise<void> {
        const given = this.#given;
        await listening(context.signal, this.#client, path, (connection) => {
            take(given === undefined ? connection : paid(connection, given));
        });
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
        const crossed = (bytes: number): void => {
            this.#crossed.add(bytes);
        };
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
                told.reject(broken() ?? new Error(unstarted, { cause: error }));
                return;
            }
            heard(context, channel, { broken, crossed, ended, most, told });
            opened.resolve(channel);
        });
        const answered = async (): Promise<Ran> => {
            const channel = await opened.promise;
            await handed(channel, stdin, crossed, (why) => {
                ended(channel, why);
            });
            return await told.promise;
        };
        return await Promise.race([told.promise, answered()]);
    }

    close(): void {
        this.#client.end();
        this.#life?.leave();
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
    const { brings, fingerprint, pulse = usual, time, user } = login;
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
    let given;
    try {
        given = await connected(
            context,
            client,
            {
                ...asking(pulse),
                algorithms: algorithms(guestHostKeys()),
                authHandler: [{ agent, type: 'agent', username: user }],
                brings,
                hostVerifier: (blob) => {
                    other =
                        typeOf(blob) !== guestHostKeys()[0] || fingerprintOf(blob) !== fingerprint;
                    return !other;
                },
                readyTimeout: handshake,
                sock: stream,
                time,
                username: user,
                who: fingerprint,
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
    return new Shell(client, new Life(stream, 'the machine', pulse), given);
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
