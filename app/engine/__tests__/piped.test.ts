import type { Dialled } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { badName, noMachine } from '@spwn/core/machine/machine/contract/modes';
import { heldFolder } from '@spwn/test/run';
import { chmodSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { closed, unreached } from '../modes.ts';
import { pipe } from '../piped.ts';
import type { Piping } from '../piped.ts';
import { entry, stateOf } from './__setup__/entry.ts';

// value: what one pipe did: the lines it sent the engine, the addresses it carried a session to, what it refused.
type Seen = { asked: string[]; carried: string[]; refused: string };

function blank(): Seen {
    return { asked: [], carried: [], refused: '' };
}

// value: an engine of this user that answers each connection with the one line handed, and keeps what it was asked.
function answering(line: string, seen: Seen, open = true): Piping {
    return {
        answers: async () => await Promise.resolve(open),
        carry: async (_context: Context, address: string) => {
            seen.carried.push(address);
            await Promise.resolve();
        },
        dial: async (): Promise<Dialled> => {
            const lines = [new TextEncoder().encode(`${line}\n`)];
            return await Promise.resolve({
                close: () => {
                    lines.length = 0;
                },
                read: async () => await Promise.resolve(lines.shift()),
                write: (bytes: Uint8Array) => {
                    seen.asked.push(new TextDecoder().decode(bytes));
                },
            });
        },
        err: (text: string) => {
            seen.refused += text;
        },
    };
}

const dev = toldLine({
    answer: { address: '192.168.64.7', config: '/state/ssh/config', machine: 'dev' },
    kind: 'answer',
});

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under the short folder of the run, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = heldFolder('c');
    homes.push(home);
    return home;
}

// value: a fake engine of this user on the socket of a home, its folder of state its user's alone, which answers each
// line asked with the one line handed, and keeps what it was asked.
function engineAnswering(
    home: string,
    line: string,
): { readonly lines: string[]; readonly server: Bun.UnixSocketListener<undefined> } {
    mkdirSync(stateOf(home), { mode: 0o700, recursive: true });
    const lines: string[] = [];
    const server = Bun.listen({
        socket: {
            data: (socket, bytes) => {
                lines.push(new TextDecoder().decode(bytes));
                socket.write(`${line}\n`);
                socket.end();
            },
        },
        unix: join(stateOf(home), 'engine.sock'),
    });
    return { lines, server };
}

// value: the entry run as `internal pipe <machine>` in a home, its input the bytes handed, then ended.
async function ranAsPipe(
    home: string,
    machine: string,
    input: string,
): Promise<{ exit: number; stderr: string; stdout: string }> {
    const run = Bun.spawn([process.execPath, entry, 'internal', 'pipe', machine], {
        env: { HOME: home },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'pipe',
    });
    await run.stdin.write(input);
    await run.stdin.end();
    const [exit, stdout, stderr] = await Promise.all([
        run.exited,
        new Response(run.stdout).text(),
        new Response(run.stderr).text(),
    ]);
    return { exit, stderr, stdout };
}

describe('piped', () => {
    test('internal pipe asks the engine where the machine runs by machines.ssh, then carries the session to its address', async () => {
        // Given - an engine that answers dev at its address
        const saw = blank();

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', answering(dev, saw));

        // Then - one call asked, machines.ssh of dev, the session carried to its address, nothing refused
        expect([exit, saw.asked.length, saw.carried, saw.refused]).toStrictEqual([
            0,
            1,
            ['192.168.64.7'],
            '',
        ]);
        expect(saw.asked[0]).toContain('"call":"machines.ssh"');
        expect(saw.asked[0]).toContain('"machine":"dev"');
    });

    test.each([['-oProxyCommand=touch'], ['--help'], ['Dev'], ['This Mac'], ['']])(
        'a name that is no machine name, %j, is refused before the engine is asked',
        async (name) => {
            // Given - an engine that would answer
            const saw = blank();

            // When - the pipe of that name is run
            const exit = await pipe(background(), name, answering(dev, saw));

            // Then - a refusal of the name, said with its repair, exit 2, nothing asked nor carried
            expect([exit, saw.asked, saw.carried]).toStrictEqual([2, [], []]);
            expect(saw.refused.startsWith(badName.when)).toBe(true);
            expect(saw.refused.endsWith(`  repair: ${badName.repair}\n`)).toBe(true);
        },
    );

    test('with no engine of this user answering, the pipe says Spwn is not open, and carries nothing', async () => {
        // Given - no engine answering on the socket
        const saw = blank();

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', answering(dev, saw, false));

        // Then - closed, said with its repair, exit 1, nothing asked nor carried
        expect([exit, saw.asked, saw.carried, saw.refused]).toStrictEqual([
            1,
            [],
            [],
            `${closed.when}: Spwn Next\n  repair: ${closed.repair}\n`,
        ]);
    });

    test("the engine's refusal of the machine is told before the first byte, and nothing is carried", async () => {
        // Given - an engine that knows no machine dev
        const saw = blank();
        const refusing = toldLine({ failure: noMachine.of('dev'), kind: 'failure' });

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', answering(refusing, saw));

        // Then - its refusal told, exit 2, nothing carried
        expect([exit, saw.carried, saw.refused]).toStrictEqual([
            2,
            [],
            `${noMachine.when}: dev\n  repair: ${noMachine.repair}\n`,
        ]);
    });

    test('a machine whose port 22 cannot be reached is told with its address, exit 1', async () => {
        // Given - an engine that answers dev, and a carry that cannot reach it
        const saw = blank();
        const piping: Piping = {
            ...answering(dev, saw),
            carry: async () => {
                await Promise.reject(new Error('connect ECONNREFUSED 192.168.64.7:22'));
            },
        };

        // When - the pipe of dev is run
        const exit = await pipe(background(), 'dev', piping);

        // Then - unreached, its address and the cause said, exit 1
        expect([exit, saw.refused]).toStrictEqual([
            1,
            `${unreached.when}: dev at 192.168.64.7: connect ECONNREFUSED 192.168.64.7:22\n  repair: ${unreached.repair}\n`,
        ]);
    });

    test.each([
        ['no address', { config: '/state/ssh/config', machine: 'dev' }],
        ['an empty address', { address: '', config: '/state/ssh/config', machine: 'dev' }],
        ['a blank address', { address: ' ', config: '/state/ssh/config', machine: 'dev' }],
        ['127.0.0.1', { address: '127.0.0.1', config: '/state/ssh/config', machine: 'dev' }],
        ['127.8.0.3', { address: '127.8.0.3', config: '/state/ssh/config', machine: 'dev' }],
        ['::1', { address: '::1', config: '/state/ssh/config', machine: 'dev' }],
        ['[::1]', { address: '[::1]', config: '/state/ssh/config', machine: 'dev' }],
        ['localhost', { address: 'localhost', config: '/state/ssh/config', machine: 'dev' }],
        ['LocalHost', { address: 'LocalHost', config: '/state/ssh/config', machine: 'dev' }],
    ])(
        'an engine that answers %s is refused as unreached, and nothing is carried',
        async (_name, answer) => {
            // Given - an engine whose answer is no address of a guest
            const saw = blank();
            const told = toldLine({ answer, kind: 'answer' });

            // When - the pipe of dev is run
            const exit = await pipe(background(), 'dev', answering(told, saw));

            // Then - unreached, said with its repair, exit 1, nothing carried to this Mac
            expect([exit, saw.carried]).toStrictEqual([1, []]);
            expect(saw.refused.startsWith(`${unreached.when}: dev at `)).toBe(true);
            expect(saw.refused.endsWith(`\n  repair: ${unreached.repair}\n`)).toBe(true);
        },
    );

    test('the entry run as internal pipe with no engine of this user answering says Spwn is not open, and makes no folder', async () => {
        // Given - a home where no engine answers
        const home = homed();

        // When - the entry is run as the ProxyCommand of dev
        const said = await ranAsPipe(home, 'dev', '');

        // Then - closed, said with its repair, exit 1, nothing on its output, no folder of state made
        expect([
            said.exit,
            said.stdout,
            said.stderr,
            existsSync(join(home, '.local')),
        ]).toStrictEqual([1, '', `${closed.when}: Spwn Next\n  repair: ${closed.repair}\n`, false]);
    });

    test('the entry run as internal pipe of a word that is no machine name refuses it before the engine is asked', async () => {
        // Given - a fake engine that would answer
        const home = homed();
        const engine = engineAnswering(home, '{"answer":{"address":"127.0.0.1"}}');

        // When - the entry is run as the ProxyCommand of an option
        const said = await ranAsPipe(home, '-oProxyCommand=touch', '');
        engine.server.stop(true);

        // Then - the name refused, exit 2, the engine never asked
        expect([said.exit, said.stdout, engine.lines]).toStrictEqual([2, '', []]);
        expect(said.stderr).toStartWith(`${badName.when}: -oProxyCommand=touch`);
    });

    test('the entry run as internal pipe never asks an engine whose socket stands in a folder open to others', async () => {
        // Given - a fake engine whose folder of state others may enter and list
        const home = homed();
        const engine = engineAnswering(home, '{"answer":{"address":"127.0.0.1"}}');
        chmodSync(stateOf(home), 0o755);

        // When - the entry is run as the ProxyCommand of dev
        const said = await ranAsPipe(home, 'dev', '');
        engine.server.stop(true);

        // Then - closed, said with its repair, exit 1, the socket never dialled for a call
        expect([said.exit, said.stdout, said.stderr, engine.lines]).toStrictEqual([
            1,
            '',
            `${closed.when}: Spwn Next\n  repair: ${closed.repair}\n`,
            [],
        ]);
    });

    // invariant: a fake guest cannot listen on port 22 where a proof runs (an sshd holds it, and a port under 1024 is
    // root's), so the guest answered is one no dial reaches, the broadcast address: what is proved is the way from the
    // entry to the dial of the machine's port 22 at the address the engine answered.
    test('the entry run as internal pipe asks the engine where the machine runs, then dials its port 22 there', async () => {
        // Given - a fake engine that answers dev at an address no dial reaches
        const home = homed();
        const engine = engineAnswering(
            home,
            '{"answer":{"machine":"dev","address":"255.255.255.255","config":"/state/ssh/config"}}',
        );

        // When - the entry is run as the ProxyCommand of dev
        const said = await ranAsPipe(home, 'dev', 'SSH-2.0-client\r\n');
        engine.server.stop(true);

        // Then - machines.ssh of dev asked, the dial of its port 22 at that address told unreached, nothing printed
        expect([said.exit, said.stdout]).toStrictEqual([1, '']);
        expect(said.stderr).toStartWith(`${unreached.when}: dev at 255.255.255.255: `);
        expect(said.stderr).toEndWith(`\n  repair: ${unreached.repair}\n`);
        expect(engine.lines.join('')).toContain('"call":"machines.ssh"');
        expect(engine.lines.join('')).toContain('"machine":"dev"');
    });
});
