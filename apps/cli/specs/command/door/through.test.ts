import { missing, scopeMissing } from '@spwn/core/engine/engine/contract/scoped';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { chmodSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import type { Socket } from 'node:net';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

import { carried, loginThrough } from '../../../infrastructure/outbound/engine/through.ts';
import { answering, homeOf, left, stateOf } from '../__setup__/device.ts';

const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));
const root = '/tmp';

// value: what the program laid in a machine is built with, as `make` builds it.
const laid = ['--define', 'SPWN_GUEST:true'];

const hostKey = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKdHCmQ1nX6E1rIw7Bp4Ag8Fz2uJ3c5Wl3P5vXy5S8bN';
const granted = `${toldLine({ kind: 'none' })}\n`;

const answer = { address: '192.168.64.9', config: '', hostKey, machine: 'lab' };

// value: a machine whose Mac lets sessions through as `each` does, and the first lines it heard.
async function machine(each: (socket: Socket, rest: Buffer) => void) {
    const home = homeOf(root);
    const folder = stateOf(home, 'door');
    const asked: string[] = [];
    const server = createServer((socket) => {
        socket.on('error', () => undefined);
        socket.once('data', (first: Buffer) => {
            const end = first.indexOf(0x0a);
            asked.push(first.subarray(0, end).toString());
            each(socket, first.subarray(end + 1));
        });
    });
    const path = join(folder, 'pipe.sock');
    await new Promise<void>((resolve) => {
        server.listen(path, resolve);
    });
    chmodSync(path, 0o600);
    const stop = answering(home, [], 'door');
    return {
        asked,
        close: () => {
            stop();
            server.close();
        },
        home,
        place: join(folder, '..'),
    };
}

function typed(
    home: string,
    stdin: 'ignore' | Blob,
    words: readonly string[],
    build: readonly string[] = laid,
) {
    return Bun.spawn([process.execPath, ...build, entry, ...words], {
        cwd: home,
        env: { HOME: home, PATH: '/usr/bin:/bin' },
        stderr: 'pipe',
        stdin,
        stdout: 'pipe',
    });
}

describe('through', () => {
    afterEach(left);

    test('a session carries every byte of both streams, and ends well with the other side', async () => {
        // Given - a machine whose Mac hands back all it is sent, then ends
        const on = await machine((socket, rest) => {
            socket.write(granted);
            socket.write(rest);
            socket.pipe(socket);
        });
        const bytes = new Uint8Array(24 * 1024 * 1024).map((_, at) => (at * 31) % 251);

        // When - its ssh has its own program carry a session
        const run = typed(on.home, new Blob([bytes]), ['internal', 'pipe', 'lab']);
        const came = Buffer.from(await new Response(run.stdout).arrayBuffer());
        const exit = await run.exited;
        on.close();

        // Then - the same bytes came back, and nothing beside them
        expect(came.equals(bytes)).toBe(true);
        expect([exit, on.asked]).toStrictEqual([0, ['lab']]);
    });

    test('a session the Mac refuses says why on the stream of errors, and carries nothing', async () => {
        // Given - a machine whose Mac refuses
        const on = await machine((socket) => {
            const failure = scopeMissing.of(missing('machines ssh', 'dev', 'machines:use'));
            socket.end(`${toldLine({ failure, kind: 'failure' })}\n`);
        });

        // When - its ssh asks for a session
        const run = typed(on.home, 'ignore', ['internal', 'pipe', 'lab']);
        const said = [await new Response(run.stdout).text(), await new Response(run.stderr).text()];
        const exit = await run.exited;
        on.close();

        // Then - it says what to ask the owner
        expect([exit, said[0]]).toStrictEqual([1, '']);
        expect(said[1]).toContain('dev needs machines:use');
    });

    test.each<[string, string, string, string]>([
        ['the other machine', 'OpenSSH_8.4p1 Debian-5', 'OpenSSH_9.6p1', 'lab has OpenSSH 8.4'],
        ['this machine', 'OpenSSH_9.6p1', 'OpenSSH_8.8', 'this machine has OpenSSH 8.8'],
        ['neither', 'OpenSSH_8.9p1', 'OpenSSH_10.0', ''],
    ])(
        'an OpenSSH too old to name the host in its login is said by its version, when it is of %s',
        async (_whose, there, here, says) => {
            // Given - a machine whose Mac opens the session, where an OpenSSH of the case greets and hangs up once greeted
            const on = await machine((socket) => {
                socket.write(`${granted}SSH-2.0-${there}\r\n`);
                const over = (): void => {
                    socket.end();
                };
                socket.once('data', over).once('end', over);
            });

            // When - the ssh of this machine greets in turn
            const run = typed(on.home, new Blob([`SSH-2.0-${here}\r\n`]), [
                'internal',
                'pipe',
                'lab',
            ]);
            const said = await new Response(run.stderr).text();
            await run.exited;
            on.close();

            // Then - what is too old is named with what still works, and nothing is said of one that is not
            expect(said.slice(0, says.length)).toBe(says);
            expect(said.includes('machines cp`')).toBe(says !== '');
        },
    );

    test('a session the Mac says nothing of is given up on', async () => {
        // Given - a machine whose Mac is gone, its socket left
        const on = await machine(() => undefined);
        const said: string[] = [];
        const write = (text: string): void => {
            said.push(text);
        };

        // When - its program waits no longer than it may
        const exit = await carried(['lab'], {
            err: { write },
            most: 50,
            place: on.place,
            stdin: new PassThrough(),
            stdout: new PassThrough(),
        });
        on.close();

        // Then - it says so
        expect([exit, said]).toStrictEqual([1, ['the Mac of this machine does not answer\n']]);
    });

    test('the ssh of a command run in another machine is carried by its own program through the door', async () => {
        // Given - a machine whose Mac opens the session, where nobody speaks ssh
        const on = await machine((socket) => {
            socket.end(granted);
        });

        const spwn = join(on.home, 'spwn');
        writeFileSync(
            spwn,
            `#!/bin/sh\nexec '${process.execPath}' ${laid.join(' ')} '${entry}' "$@"\n`,
        );
        chmodSync(spwn, 0o700);

        // When - the way its ssh is given to lab is run as ssh runs it, by a shell
        const words = loginThrough(on.place, spwn)(answer, ['true']);
        const way = words.find((word) => word.startsWith('ProxyCommand='))?.slice(13) ?? 'false';
        const env = { HOME: on.home, PATH: '/usr/bin:/bin' };
        const ran = Bun.spawn(['/bin/sh', '-c', way], { env, stderr: 'ignore' });
        const exit = await ran.exited;
        on.close();

        // Then - the session was asked of the door, and ended well with it
        expect([exit, on.asked]).toStrictEqual([0, ['lab']]);
    });

    test('a program that was not laid in a machine has no such command, whatever its folders hold', async () => {
        // Given - a home with a door
        const on = await machine((socket) => {
            socket.end(granted);
        });

        // When - the words are typed to any other build
        const words = ['internal', 'pipe', 'lab'];
        const run = typed(on.home, 'ignore', words, []);
        const said = await new Response(run.stderr).text();
        const exit = await run.exited;
        on.close();

        // Then - it is no command, and the door heard nothing
        expect([exit === 0, on.asked]).toStrictEqual([false, []]);
        expect(said).toMatch(/internal/u);
    });
});
