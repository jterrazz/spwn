import type { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Dialer } from 'ssh2';

import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { connected } from './dial.ts';
import { algorithms, Enclave, signer } from './key.ts';
import type { Key } from './key.ts';
import { reach } from './network.ts';
import { CutError } from './ran.ts';
import type { Ran } from './ran.ts';
import { bufferOf, fingerprintOf, typeOf } from './ssh.ts';
import { handshake } from './wire.ts';

// value: the one host key type a guest is pinned by: the ed25519 key its lockdown makes and prints.
export function guestHostKeys(): readonly string[] {
    return ['ssh-ed25519'];
}

// value: who a guest is logged in as, and the print of the host key pinned for it.
export type Login = { readonly fingerprint: string; readonly user: string };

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

// value: a stream kept up to its most bytes, the rest read and dropped, so a guest that prints without end fills no
// memory.
function bounded(most: number): {
    readonly add: (chunk: Buffer) => void;
    readonly kept: () => string;
} {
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
        kept: () => Buffer.concat(parts).toString(),
    };
}

// value: a guest's own sshd, reached under the host key pinned for it, which runs one command at a time.
export class Shell {
    readonly #client: Dialer;

    constructor(client: Dialer) {
        this.#client = client;
    }

    // invariant: a command reaches the guest as its words, each quoted whole for the shell sshd hands it to, so no
    // word is read as more than one, as an option of the shell, or as a second command; a word holding a NUL and an
    // empty command are refused before anything is sent. What it prints is kept up to `most` bytes on each stream,
    // the rest dropped. Its input reaches the channel as the very bytes handed, never copied, since a program written
    // into a machine is a hundred megabytes. A command cut by its context is sent a kill and its session closed, and the cut is answered at
    // once with what it printed before, never after the command chooses to end.
    async run(
        context: Context,
        words: readonly string[],
        stdin: Uint8Array,
        most: number,
    ): Promise<Ran> {
        const line = quoted(words);
        return await new Promise((resolve, reject) => {
            this.#client.exec(line, (error, channel) => {
                if (error !== undefined) {
                    reject(error);
                    return;
                }
                const output = bounded(most);
                const errors = bounded(most);
                let exit = 0;
                const said = (): Ran => ({ errors: errors.kept(), exit, output: output.kept() });
                const cut = (): void => {
                    channel.signal('KILL');
                    channel.close();
                    reject(new CutError(said()));
                };
                context.signal.addEventListener('abort', cut, { once: true });
                channel.on('data', (chunk: unknown) => {
                    output.add(bufferOf(chunk));
                });
                channel.stderr.on('data', (chunk: unknown) => {
                    errors.add(bufferOf(chunk));
                });
                channel.on('exit', (code: null | number) => {
                    exit = code ?? -1;
                });
                channel.on('close', () => {
                    context.signal.removeEventListener('abort', cut);
                    resolve(said());
                });
                channel.end(Buffer.from(stdin.buffer, stdin.byteOffset, stdin.byteLength));
            });
        });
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
    const { fingerprint, user } = login;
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
    return new Shell(client);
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
