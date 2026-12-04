import type { Dialled } from '@spwn/core/kernel/command/lines';
import { toldLine } from '@spwn/core/kernel/command/wire';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { badName, noMachine } from '@spwn/core/machine/machine/contract/modes';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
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

// value: what a fake guest heard, and the bytes it greets every connection with, as an sshd says its version first.
const greeting = 'SSH-2.0-fake-guest\r\n';
const heard: string[] = [];

// invariant: a fake guest on port 22 of the loopback, where this run may listen there (a Mac with no sshd on it, a
// root of a network of its own); none elsewhere, where the case that needs one is skipped, said as skipped. It greets,
// keeps what it is sent, and ends when its peer ends.
function guestOn22(): Bun.TCPSocketListener<undefined> | undefined {
    try {
        return Bun.listen({
            hostname: '127.0.0.1',
            port: 22,
            socket: {
                data: (_socket, bytes) => {
                    heard.push(new TextDecoder().decode(bytes));
                },
                end: (socket) => {
                    socket.end();
                },
                open: (socket) => {
                    socket.write(greeting);
                },
            },
        });
    } catch {
        return undefined;
    }
}

const guest = guestOn22();
const withAGuest = guest === undefined ? describe.skip : describe;
const homes: string[] = [];

afterAll(() => {
    guest?.stop(true);
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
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
            `${closed.when}\n  repair: ${closed.repair}\n`,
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
        ]).toStrictEqual([1, '', `${closed.when}\n  repair: ${closed.repair}\n`, false]);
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
});

withAGuest('piped, with a fake guest on port 22', () => {
    test('the entry run as internal pipe asks the engine where the machine runs, then carries the session between its streams and the guest', async () => {
        // Given - a fake engine that answers dev on the loopback, and the fake guest on its port 22
        const home = homed();
        const engine = engineAnswering(
            home,
            '{"answer":{"machine":"dev","address":"127.0.0.1","config":"/state/ssh/config"}}',
        );
        heard.length = 0;

        // When - the entry is run as the ProxyCommand of dev, its input a client's first line
        const said = await ranAsPipe(home, 'dev', 'SSH-2.0-client\r\n');
        engine.server.stop(true);

        // Then - machines.ssh of dev asked, the guest's greeting carried out, the client's line carried in
        expect([said.exit, said.stdout, said.stderr, heard.join('')]).toStrictEqual([
            0,
            greeting,
            '',
            'SSH-2.0-client\r\n',
        ]);
        expect(engine.lines.join('')).toContain('"call":"machines.ssh"');
        expect(engine.lines.join('')).toContain('"machine":"dev"');
    });
});
