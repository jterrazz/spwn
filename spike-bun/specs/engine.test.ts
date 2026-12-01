import { expect, test } from 'bun:test';
import { statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';

import { listen, own, socket } from '../app/engine/engine.js';
import type { Door } from '../app/engine/engine.js';
import { run } from '../core/engine/system/child.js';
import { peer } from '../core/engine/system/peer.js';
import { bare, folder } from './world.js';

async function asked(at: string, line: string): Promise<string> {
    return await new Promise((resolve, reject) => {
        let read = '';
        void Bun.connect({
            socket: {
                close(): void {
                    resolve(read);
                },
                data(_socket, part): void {
                    read += part.toString();
                },
                open(connection): void {
                    connection.write(`${line}\n`);
                },
            },
            unix: at,
        }).catch(reject);
    });
}

// invariant: the engine answers its own user on a socket open to that user alone, and the kernel is who says the
// peer: asked of a real connection, it says the user this proof runs as.
test('the engine answers a peer the kernel says is its own user', async () => {
    const at = folder();
    const seen: (number | undefined)[] = [];
    const door: Door = {
        ...own,
        reads: (connection) => {
            seen.push(peer(connection));
            return seen.at(-1);
        },
    };
    const engine = listen(at, bare(at), door);
    try {
        expect(statSync(path.join(at, socket)).mode & 0o777).toBe(0o600);
        expect(await asked(path.join(at, socket), '{"call":"engine.status","input":{}}')).toBe(
            '{"answer":{"open":true,"calls":8,"machines":[]}}\n',
        );
        expect(seen).toEqual([process.getuid?.()]);
    } finally {
        engine.stop();
    }
});

// invariant: a peer of another user, or one whose user cannot be read, is closed unanswered, whatever the socket's
// mode let through, and the log says so in one line.
test('the engine closes a peer of another user unanswered', async () => {
    for (const [reads, said] of [
        [(): number => 0, 'a connection of user 0 was closed unanswered'],
        [
            (): undefined => undefined,
            'a connection of a user that cannot be read was closed unanswered',
        ],
    ] as const) {
        const at = folder();
        const log: string[] = [];
        const engine = listen(at, bare(at), { log: (line) => log.push(line), reads, user: 501 });
        try {
            expect(await asked(path.join(at, socket), '{"call":"engine.status","input":{}}')).toBe(
                '',
            );
            expect(log).toEqual([said]);
        } finally {
            engine.stop();
        }
    }
});

// invariant: a child is started by its whole path with none of the engine's variables, in the folder it is given, and
// its exit is read; a program named by no whole path is never looked for.
test('a child runs with a cleared environment, by its whole path', async () => {
    const at = folder();
    process.env.SPIKE_SECRET = 'held by the engine';
    const said = await run({ folder: at, home: at }, '/usr/bin/env', []);
    expect(said).toEqual({ exit: 0, output: `HOME=${at}\nPATH=/usr/bin:/bin\n` });
    expect((await run({ folder: at, home: at }, '/bin/sh', ['-c', 'pwd; exit 7'])).exit).toBe(7);
    expect(run({ folder: at, home: at }, 'ssh', [])).rejects.toThrow(
        'a program named by no whole path: ssh',
    );
});

// invariant: the one ssh is the system's, asked with no question for a person: a machine that does not answer is an
// exit read, never a wait.
test('the pinned ssh answers an exit for a machine that is not there', async () => {
    const at = folder();
    const { reach, ssh } = await import('../core/engine/system/child.js');
    expect(ssh).toBe('/usr/bin/ssh');
    expect(
        (await reach({ folder: at, home: at }, 'spike-no-such-machine.invalid', ['true'])).exit,
    ).toBe(255);
});
