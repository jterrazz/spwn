import { generateKeyPairSync, sign } from 'node:crypto';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { Server } from 'ssh2';
import type { Protocol, Ran } from 'ssh2';

import { algorithms, parsedOf } from '../../key.ts';
import type { Pulse } from '../../life.ts';
import { usual } from '../../life.ts';
import { fingerprintOf, lineOf, marshal } from '../../ssh.ts';
import { pair } from './held.ts';

// value: a line between two ends that can go dead as a machine that vanishes does: nothing crosses it either way, and
// neither end is told.
export type Line = {
    readonly cut: () => void;
    readonly far: Socket;
    readonly mend: () => void;
    readonly near: Socket;
};

export async function line(): Promise<Line> {
    const [near, left] = await pair();
    const [right, far] = await pair();
    const mend = (): void => {
        left.pipe(right);
        right.pipe(left);
    };
    const cut = (): void => {
        for (const [from, to] of [
            [left, right],
            [right, left],
        ] as const) {
            from.unpipe(to);
            from.pause();
        }
    };
    for (const end of [near, left, right, far]) {
        end.on('error', () => undefined);
    }
    mend();
    return { cut, far, mend, near };
}

// value: a guest's sshd, its host key's print, what it does with each command it is asked and with each socket, which
// it refuses when nothing is said, and what stands it on an end of a line.
export function sshd(
    ran: (channel: Ran, command: string, protocol: Protocol) => void,
    bound?: (protocol: Protocol) => void,
): {
    readonly fingerprint: string;
    readonly on: (far: Socket) => void;
} {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const { x = '' } = publicKey.export({ format: 'jwk' });
    const point = Buffer.from(x, 'base64url');
    const blob = marshal('ssh-ed25519', point);
    const host = parsedOf(lineOf(blob));
    const listener = new Server({
        algorithms: algorithms(['ssh-ed25519']),
        hostKeys: [
            {
                key: Object.assign(host, {
                    getPrivatePEM: (): string => 'held by the proof',
                    sign: (data: Buffer): Buffer => sign(undefined, data, privateKey),
                }),
            },
        ],
        ident: 'OpenSSH_9.6',
    });
    listener.on('connection', (connection) => {
        connection.on('error', () => undefined);
        connection.on('authentication', (asked) => {
            asked.accept();
        });
        const { _protocol: protocol } = connection;
        connection.on('request', (accept, reject) => {
            if (bound === undefined) {
                reject?.();
                return;
            }
            accept?.();
            bound(protocol);
        });
        connection.on('session', (accept) => {
            accept().on('exec', (begin, _reject, { command }) => {
                ran(begin(), command, protocol);
            });
        });
    });
    return {
        fingerprint: fingerprintOf(blob),
        on: (far) => {
            listener.injectSocket(far);
        },
    };
}

// value: a guest on this host's loopback, dialed from another program, each of whose commands reads its input to its
// end and answers how many bytes came.
export async function reading(): Promise<{
    close: () => void;
    fingerprint: string;
    port: number;
}> {
    const { fingerprint, on } = sshd((channel) => {
        let came = 0;
        channel.on('data', (chunk: Buffer) => {
            came += chunk.length;
        });
        channel.on('end', () => {
            channel.write(String(came));
            channel.exit(0);
            channel.close();
        });
    });
    const server = createServer((far) => {
        far.on('error', () => undefined);
        on(far);
    });
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    return {
        close: () => {
            server.close();
        },
        fingerprint,
        port: typeof address === 'object' && address !== null ? address.port : 0,
    };
}

// value: a quick sign of life: 0.4 s without one is a far end gone.
export const brisk: Pulse = { ...usual, every: 50 };

async function after(ms: number): Promise<void> {
    await new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
    });
}

// value: a line dead twice, each time for half the quick limit.
export async function faltered(on: Line): Promise<void> {
    for (const pause of [200, 200]) {
        await after(pause);
        on.cut();
        await after(pause);
        on.mend();
    }
}

// value: a guest whose `true` ends at once, whose `quiet` ends after two seconds in which it says nothing, and any
// other of whose commands never ends; `begun` answers once it began one, and a `cat` once it was handed something.
export async function stood(): Promise<{ begun: Promise<true>; fingerprint: string; on: Line }> {
    const on = await line();
    const begun = Promise.withResolvers<true>();
    const { fingerprint, on: stand } = sshd((channel, command) => {
        if (command.includes('cat')) {
            channel.once('data', () => {
                begun.resolve(true);
            });
        } else {
            begun.resolve(true);
        }
        channel.resume();
        if (command.includes('true') || command.includes('quiet')) {
            setTimeout(
                () => {
                    channel.exit(0);
                    channel.close();
                },
                command.includes('quiet') ? 2000 : 0,
            );
        }
    });
    stand(on.far);
    return { begun: begun.promise, fingerprint, on };
}

// value: a clock turned by hand: each look comes when the proof brings it, after the time it says passed; `waits`
// says whether one is still to come.
export function byHand(): {
    look: (passed?: number) => void;
    pulse: Pulse;
    waits: () => boolean;
} {
    let at = 0;
    let next: (() => void) | undefined;
    return {
        look: (passed = usual.every) => {
            at += passed;
            const look = next;
            next = undefined;
            look?.();
        },
        pulse: {
            ...usual,
            next: (look) => {
                next = look;
                return () => {
                    next = undefined;
                };
            },
            now: () => at,
        },
        waits: () => next !== undefined,
    };
}
