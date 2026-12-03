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
import { oldPlaces, oldStands } from '@spwn/core/engine/engine';
import type { Held } from '@spwn/core/engine/system/contract';
import { join } from 'node:path';

import { answered, endedWithin, entry, startedIn, stateOf, told } from './__setup__/entry.ts';
import { asked, local } from './__setup__/ground.ts';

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

// value: the pid the engine wrote in its lock, the one that holds the socket.
function pidOf(home: string): number {
    return Number(readFileSync(join(stateOf(home), 'engine.lock'), 'utf8').trim());
}

// value: the folder of the engine's state held by a system of the proof's own, whose lock it asks.
async function heldIn(home: string): Promise<Held> {
    const folder = await (await local(home, stateOf(home))).held(stateOf(home));
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    return folder;
}

function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: whether, within two seconds, the process of that pid is gone, its socket removed and its lock free.
async function gone(folder: Held, pid: number): Promise<boolean> {
    for (let tries = 0; tries < 40; tries += 1) {
        const lock = alive(pid) ? undefined : await folder.lock('engine.lock');
        if (lock !== undefined && 'release' in lock) {
            await lock.release();
            if ((await folder.stat('engine.sock')) === undefined) {
                return true;
            }
        }
        await Bun.sleep(50);
    }
    return false;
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

    test('testTheEngineEndsOnTerm: an engine sent SIGTERM ends well at once, its socket and its lock let go', async () => {
        // Given - the engine's entry started in a home, its stdin held, answering, and the pid it wrote in its lock
        const home = homed();
        const opened = startedIn(home, home);
        const said = await answered(home);
        const pid = pidOf(home);
        const folder = await heldIn(home);

        // When - it is sent SIGTERM, its stdin still held
        process.kill(pid, 'SIGTERM');
        const left = await gone(folder, pid);
        const ended = await endedWithin(opened);
        await folder.close();

        // Then - within two seconds the process is gone, its socket removed and its lock free, and it ended with 0
        expect([said.exit, pid, left, ended, listed(home)]).toStrictEqual([
            0,
            opened.pid,
            true,
            0,
            ['door', 'engine.lock', 'logs', 'memory.db'],
        ]);
    }, 20_000);

    test('testTheEngineDiesWithItsParent: the holder of its stdin killed with no word, the engine is gone within two seconds and ends well', async () => {
        // Given - a shell that holds the write end of the engine's stdin and says its pid, and the engine reading it
        const home = homed();
        const holder = join(home, 'holder');
        const pipeline = Bun.spawn(
            [
                '/bin/sh',
                '-c',
                `/bin/sh -c 'echo $$ > "$HOME/holder"; exec /bin/sleep 30' | exec "$0" "$1"`,
                process.execPath,
                entry,
            ],
            { env: { HOME: home }, stderr: 'pipe', stdin: 'ignore', stdout: 'ignore' },
        );
        const said = await answered(home);
        const pid = pidOf(home);
        const folder = await heldIn(home);
        const holding = await soon(async () =>
            Promise.resolve(existsSync(holder) && /^\d+\n$/u.test(readFileSync(holder, 'utf8'))),
        );

        // When - the holder of the pipe is killed with SIGKILL
        process.kill(Number(readFileSync(holder, 'utf8').trim()), 'SIGKILL');
        const left = await gone(folder, pid);
        const ended = await endedWithin(pipeline);
        await folder.close();

        // Then - the engine is gone within two seconds, its socket removed and its lock free, and it ended with 0
        expect([said.exit, holding, left, ended]).toStrictEqual([0, true, true, 0]);
    }, 20_000);

    test('an engine whose home still holds the old program refuses to open, says to remove it first, and makes nothing', () => {
        // Given - a home where the old program's command stands
        const home = homed();
        const [, command] = oldPlaces(home);
        if (command === undefined) {
            throw new Error('the old program has a command');
        }
        mkdirSync(join(home, '.local', 'bin'), { mode: 0o700, recursive: true });
        writeFileSync(command, '#!/bin/sh\n', { mode: 0o700 });
        const run = ranIn(home);

        // Then - it is refused, the command named with the repair, and no folder of state was made
        expect([
            run.exitCode,
            run.stdout.toString(),
            run.stderr.toString(),
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([
            2,
            '',
            `${oldStands.when}: ${command}\n  repair: ${oldStands.repair}\n`,
            false,
        ]);
    });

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
