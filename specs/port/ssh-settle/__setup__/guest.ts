import type { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Dialer, Negotiated } from 'ssh2';

import { connected } from './dial.ts';
import type { DeviceKey } from './enclave.ts';
import { Enclave, goLink, handshake, linkAlgorithms } from './link.ts';
import { bufferOf, fingerprintOf, typeOf } from './wire.ts';

export interface Ran {
    errors: string;
    exit: number;
    output: string;
}

export interface Command {
    readonly cut?: AbortSignal | undefined;
    readonly input: Buffer;
    readonly most: number;
    readonly words: readonly string[];
}

export interface Shell {
    readonly close: () => void;
    readonly negotiated: () => Negotiated | undefined;
    readonly run: (command: Command) => Promise<Ran>;
}

// value: a command that was cut by its context, with what it had printed when it was.
export class CutError extends Error {
    override readonly name = 'CutError';
    readonly ran: Ran;

    constructor(ran: Ran) {
        super('cut by its context');
        this.ran = ran;
    }
}

const pinned = (fingerprint: string): boolean =>
    fingerprint.startsWith('SHA256:') && fingerprint.length === 'SHA256:'.length + 43;

// value: the words of a command as one line a POSIX shell reads back into the same words (`guest.go:122-136`).
const quoted = (words: readonly string[]): string => {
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

const ran = async (client: Dialer, command: Command): Promise<Ran> =>
    await new Promise((resolve, reject) => {
        client.exec(quoted(command.words), (error, channel) => {
            if (error !== undefined) {
                reject(error);
                return;
            }
            const output = bounded(command.most);
            const errors = bounded(command.most);
            let exit = -1;
            const said = (): Ran => ({
                errors: errors.kept().toString(),
                exit,
                output: output.kept().toString(),
            });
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
                resolve(said());
            });
            command.cut?.addEventListener('abort', () => {
                channel.signal('KILL');
                channel.close();
                reject(new CutError(said()));
            });
            channel.end(command.input);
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
        close: () => {
            client.end();
        },
        negotiated: () => negotiated,
        run: async (command) => await ran(client, command),
    };
};
