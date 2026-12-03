import { oldPlaces, oldStands } from '@spwn/core/engine/engine';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { answered, endedWithin, entry, startedIn, stateOf, told } from './__setup__/entry.ts';
import { asked } from './__setup__/ground.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        if (existsSync(join(home, 'blind'))) {
            chmodSync(join(home, 'blind'), 0o700);
        }
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
    homes.push(home);
    return home;
}

// value: the names in the engine's folder of state, sorted: the order a folder lists them in is its file system's.
function listed(home: string): readonly string[] {
    return readdirSync(stateOf(home)).toSorted();
}

// value: whether a socket at that path takes a connection, which is closed at once.
async function answers(path: string): Promise<boolean> {
    try {
        const connected = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        connected.end();
        return true;
    } catch {
        return false;
    }
}

// value: whether the condition holds within ten seconds, asked again every 50 milliseconds.
async function soon(holds: () => Promise<boolean>): Promise<boolean> {
    for (let tries = 0; tries < 200; tries += 1) {
        if (await holds()) {
            return true;
        }
        await Bun.sleep(50);
    }
    return false;
}

function dataOf(home: string): string {
    return join(home, '.local', 'share', 'spwn-next');
}

function modeOf(path: string): number | undefined {
    const stat = statSync(path, { throwIfNoEntry: false });
    return stat === undefined ? undefined : stat.mode % 0o1000;
}

function ranIn(home: string): Bun.SyncSubprocess<'pipe', 'pipe'> {
    return Bun.spawnSync([process.execPath, entry], {
        env: { HOME: home },
        stdin: 'ignore',
        timeout: 10_000,
    });
}

function fields(line: string): readonly unknown[] {
    const read: unknown = JSON.parse(line);
    return ['open', 'pid', 'since', 'socket'].map((name): unknown =>
        typeof read === 'object' && read !== null ? Reflect.get(read, name) : undefined,
    );
}

describe('engine.bin', () => {
    test('with no home the engine has no place to answer on, says so with its repair, and ends', () => {
        // Given - the entry of the engine, run by the Bun that runs this test, with an empty environment
        const run = Bun.spawnSync([process.execPath, entry], { env: {}, stdin: 'ignore' });

        // Then - it is unplaced, said with its repair, and it exits as a failure, having written nothing on stdout
        expect([run.exitCode, run.stdout.toString(), run.stderr.toString()]).toStrictEqual([
            1,
            '',
            "the engine has no place to answer on: \n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n",
        ]);
    });

    test('a home whose folder on the way others may write refuses the start, said with its repair, and binds nothing', () => {
        // Given - a home whose `.local` its group may write
        const home = homed();
        mkdirSync(join(home, '.local'), { mode: 0o700 });
        chmodSync(join(home, '.local'), 0o770);
        const run = ranIn(home);
        const state = `${home}/.local/state/spwn-next`;

        // Then - it is refused as foreign, the folder named with its mode, and no folder of state was made
        expect([
            run.exitCode,
            run.stdout.toString(),
            run.stderr.toString(),
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([
            2,
            '',
            `a folder the engine works in is not spwn-next's own: ${state}: refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${home}/.local may be written by others, mode 0770\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n`,
            false,
        ]);
    });

    test.each([
        ['still holds the old program', 0o700],
        ['holds the old program where its user may not look', 0o000],
    ] as const)(
        'an engine whose home %s refuses to open, says to remove it first, and makes nothing',
        (_case, mode) => {
            // Given - a home where the old program's command stands, its folder then set at that mode
            const home = homed();
            const command = oldPlaces(home).at(-1) ?? '';
            const commands = dirname(command);
            mkdirSync(commands, { mode: 0o700, recursive: true });
            writeFileSync(command, '#!/bin/sh\n', { mode: 0o700 });
            chmodSync(commands, mode);
            const run = ranIn(home);
            chmodSync(commands, 0o700);

            // Then - it is refused, the command named with the repair, and no folder of state was made
            expect([
                run.exitCode,
                run.stderr.toString(),
                existsSync(join(home, '.local', 'state')),
            ]).toStrictEqual([
                2,
                `${oldStands.when}: ${command}\n  repair: ${oldStands.repair}\n`,
                false,
            ]);
        },
    );

    test('internal root-plan is the child of one plan: it reads the engine on its input, ends with it, and opens no engine', () => {
        // Given - the entry run as `internal root-plan` in a home, its input ended at once
        const home = homed();
        const run = Bun.spawnSync([process.execPath, entry, 'internal', 'root-plan'], {
            env: { HOME: home },
            stdin: new Uint8Array(),
            timeout: 10_000,
        });

        // Then - it read no request and said so as the oracle's child does, and no folder of an engine's state was made
        expect([
            run.exitCode,
            run.stdout.toString(),
            run.stderr.toString(),
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([1, '', 'error: EOF\n', false]);
    });

    test('a configuration file of the folder the engine starts in that holds no sections refuses the start, and binds nothing', () => {
        // Given - a folder whose configuration.yaml is a list, the engine started from it
        const home = homed();
        writeFileSync(join(home, 'configuration.yaml'), '- one\n- two\n', { mode: 0o600 });
        const run = Bun.spawnSync([process.execPath, entry], {
            cwd: home,
            env: { HOME: home },
            stdin: 'ignore',
            timeout: 10_000,
        });

        // Then - it is refused as a configuration the engine cannot read, the file named, and no socket is left
        expect([run.exitCode, run.stderr.toString().split('\n')[0]]).toStrictEqual([
            2,
            'the configuration of the program names a key nothing declares, or gives one a value of another kind: the file: configuration.yaml is not sections of keys: it is not a map of sections',
        ]);
        expect(existsSync(join(stateOf(home), 'engine.sock'))).toBe(false);
    });

    test('the configuration file of the folder the engine starts in is read: a section no part declares refuses the start', () => {
        // Given - a folder whose configuration.yaml names a section of keys nothing declares
        const home = homed();
        writeFileSync(join(home, 'configuration.yaml'), 'nobody:\n  word: yes\n', { mode: 0o600 });
        const run = Bun.spawnSync([process.execPath, entry], {
            cwd: home,
            env: { HOME: home },
            stdin: 'ignore',
            timeout: 10_000,
        });

        // Then - it is refused by the configuration, naming what it read
        expect([run.exitCode, run.stderr.toString().includes('nobody')]).toStrictEqual([2, true]);
    });

    test("the engine's ssh agent answers once its link is joined: a request of the identities is answered", async () => {
        // Given - the engine started in a home until its agent answers
        const home = homed();
        const opened = startedIn(home, home);
        const agent = join(stateOf(home), 'agent.sock');
        await soon(async () => await answers(agent));

        // When - the agent is asked its identities, as ssh asks them
        const reply = Promise.withResolvers<Uint8Array>();
        const asking = await Bun.connect({
            socket: {
                close: () => {
                    reply.resolve(new Uint8Array());
                },
                data: (_socket, bytes) => {
                    reply.resolve(new Uint8Array(bytes));
                },
            },
            unix: agent,
        });
        asking.write(new Uint8Array([0, 0, 0, 1, 11]));
        const said = await Promise.race([reply.promise, Bun.sleep(5000).then(() => new Uint8Array())]);
        asking.end();
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - an answer of the ssh agent's own protocol, a length then its kind, and an engine ended well
        expect([said.length >= 5, ended]).toStrictEqual([true, 0]);
    }, 20_000);

    test('a call asked with Spwn closed says it is not open, and exits 3', () => {
        // Given - a home where no engine answers
        const said = told(homed(), ['status']);

        // Then - the Go's sentence, and its exit
        expect(said).toStrictEqual({
            exit: 3,
            stderr: 'Spwn is not open. Open it: spwn-next open\n',
            stdout: '',
        });
    });

    test('a call asked of the engine is answered through its socket, and the engine ends when its stdin closes', async () => {
        // Given - the engine's entry started in a home, its stdin held, then the status asked by the command line
        const home = homed();
        const opened = Bun.spawn([process.execPath, entry], {
            env: { HOME: home },
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'ignore',
        });
        const said = await answered(home);
        await opened.stdin.end();
        const ended = await opened.exited;
        const [open, pid, since, socket] = fields(said.stdout);

        // Then - the status of the engine that answered, since a moment written to the second in UTC, and an engine that ended well
        expect([said.exit, said.stderr, ended, open, pid, socket]).toStrictEqual([
            0,
            '',
            0,
            true,
            opened.pid,
            `${home}/.local/state/spwn-next/engine.sock`,
        ]);
        expect(since).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u);
    });

    test('the engine opens its memory in the folder it holds as it opens: a file of its user alone at 0600, its dump answered through its socket', async () => {
        // Given - the engine's entry started in a home, its stdin held, then the memory's dump asked on its socket
        const home = homed();
        const opened = Bun.spawn([process.execPath, entry], {
            env: { HOME: home },
            stderr: 'pipe',
            stdin: 'pipe',
            stdout: 'ignore',
        });
        await answered(home);
        const dumped = await asked(
            join(stateOf(home), 'engine.sock'),
            '{"call":"memory.dump","input":{}}',
        );
        const memory = statSync(join(stateOf(home), 'memory.db'), { throwIfNoEntry: false });
        await opened.stdin.end();
        const ended = await opened.exited;

        // Then - an answer, never a refusal of a memory not open, and the memory its user's alone, the engine ended well
        expect([
            dumped.startsWith('{"answer":'),
            memory?.isFile(),
            (memory?.mode ?? 0) % 0o1000,
            memory?.uid,
            ended,
        ]).toStrictEqual([true, true, 0o600, process.getuid?.(), 0]);
    });

    test('the engine reads the preferences file of the home it is placed by, and writes nothing of it', async () => {
        // Given - a home whose preferences file the owner wrote, and the engine's entry started in it
        const home = homed();
        const folder = join(home, '.config', 'spwn-next');
        mkdirSync(folder, { mode: 0o700, recursive: true });
        writeFileSync(join(folder, 'preferences.yaml'), 'colour: blue\n', { mode: 0o600 });
        const opened = startedIn(home, home);
        await answered(home);

        // When - its preferences are asked on its socket
        const shown = await asked(
            join(stateOf(home), 'engine.sock'),
            '{"call":"preferences.show","input":{}}',
        );
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - the file of that home is found and its line said, the file left as it was, the engine ended well
        expect([
            shown,
            readdirSync(folder),
            readFileSync(join(folder, 'preferences.yaml'), 'utf8'),
            ended,
        ]).toStrictEqual([
            '{"answer":{"file":"~/.config/spwn-next/preferences.yaml","found":true,"unread":[{"key":"colour","instead":"nothing: no preference has this name, and spwn preferences show lists the ones Spwn reads"}]}}\n',
            ['preferences.yaml'],
            'colour: blue\n',
            0,
        ]);
    }, 20_000);

    test('an engine started from a folder its user may enter but not list answers, and ends well', async () => {
        // Given - the engine's entry started from a folder at mode 0300, its stdin held, then the status asked
        const home = homed();
        const blind = join(home, 'blind');
        mkdirSync(blind, { mode: 0o300 });
        const opened = startedIn(home, blind);
        const said = await answered(home);
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - it answered, ended well, and let go of its socket
        expect([said.exit, ended, listed(home)]).toStrictEqual([
            0,
            0,
            ['door', 'engine.lock', 'logs', 'memory.db'],
        ]);
    }, 20_000);

    test('an engine whose folder becomes one its user may enter but not list still lets go of its place and ends', async () => {
        // Given - the engine's entry started from a folder of its own, which is set to mode 0300 once it answers
        const home = homed();
        const blind = join(home, 'blind');
        mkdirSync(blind, { mode: 0o700 });
        const opened = startedIn(home, blind);
        const said = await answered(home);
        chmodSync(blind, 0o300);
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - it ended well, its socket gone, and its place free: no engine answers there
        expect([said.exit, ended, listed(home), told(home, ['status']).exit]).toStrictEqual([
            0,
            0,
            ['door', 'engine.lock', 'logs', 'memory.db'],
            3,
        ]);
    }, 20_000);

    test('testTheSocketIsTheOwnersAlone', async () => {
        // Given - the engine started in a home until its agent answers and its folder of machines is made (amendment 55)
        const home = homed();
        const opened = startedIn(home, home);
        const agent = join(stateOf(home), 'agent.sock');
        const machines = join(dataOf(home), 'vms');
        const ready = await soon(async () => (await answers(agent)) && existsSync(machines));
        const modes = [
            stateOf(home),
            join(stateOf(home), 'engine.sock'),
            agent,
            join(stateOf(home), 'engine.lock'),
            dataOf(home),
            machines,
        ].map(modeOf);
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - both sockets and the lock its user's alone, the folders of its state, its data and its machines too
        expect([ready, modes, ended, existsSync(agent)]).toStrictEqual([
            true,
            [0o700, 0o600, 0o600, 0o600, 0o700, 0o700],
            0,
            false,
        ]);
    }, 20_000);

    test('a folder of machines that is a link refuses the start before anything is made, said with its repair', () => {
        // Given - a home whose folder of data holds, at the name of the machines, a link to a folder of the proof
        const home = homed();
        const data = dataOf(home);
        mkdirSync(data, { mode: 0o700, recursive: true });
        mkdirSync(join(home, 'elsewhere'), { mode: 0o700 });
        symlinkSync(join(home, 'elsewhere'), join(data, 'vms'));
        const run = ranIn(home);

        // Then - it is refused as foreign, the link named, and no folder of state was made
        expect([
            run.exitCode,
            run.stdout.toString(),
            run.stderr.toString(),
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([
            2,
            '',
            `a folder the engine works in is not spwn-next's own: ${data}: vms is a link, or no folder\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n`,
            false,
        ]);
    });

    test('a folder of machines open to others refuses the start, and the folder is left as it was', () => {
        // Given - a home whose folder of machines is made already, at mode 0755
        const home = homed();
        const machines = join(dataOf(home), 'vms');
        mkdirSync(machines, { mode: 0o700, recursive: true });
        chmodSync(machines, 0o755);
        const run = ranIn(home);

        // Then - it is refused as foreign, and the folder keeps its mode
        expect([
            run.exitCode,
            run.stderr.toString().split('\n')[0],
            modeOf(machines),
        ]).toStrictEqual([
            2,
            `a folder the engine works in is not spwn-next's own: ${dataOf(home)}: vms is not yours alone with mode 0700`,
            0o755,
        ]);
    });

    test('two engines started at once in one home: one answers, the other is refused as held and ends', async () => {
        // Given - two engines' entries started together in one fresh home, their stdins held
        const home = homed();
        const engines = [0, 1].map(() =>
            Bun.spawn([process.execPath, entry], {
                env: { HOME: home },
                stderr: 'pipe',
                stdin: 'pipe',
                stdout: 'ignore',
            }),
        );
        const [first, second] = engines;
        if (first === undefined || second === undefined) {
            throw new Error('two engines were started');
        }
        const ended = await Promise.race([
            first.exited.then(() => first),
            second.exited.then(() => second),
        ]);
        const left = ended === first ? second : first;
        const said = await answered(home);
        await left.stdin.end();
        const exits = [await ended.exited, await left.exited];
        const refusal = await new Response(ended.stderr).text();
        const [open, pid] = fields(said.stdout);
        const held = `another engine answers on this socket: ${home}/.local/state/spwn-next/engine.sock`;
        const holder = [`: pid ${String(left.pid)}`, ''].find((one) =>
            refusal.startsWith(`${held}${one}\n`),
        );

        // Then - the first to end was refused as held, by the other's pid or none yet, and the other answered and ended well
        expect([exits, holder !== undefined, said.exit, open, pid]).toStrictEqual([
            [2, 0],
            true,
            0,
            true,
            left.pid,
        ]);
    });
});
