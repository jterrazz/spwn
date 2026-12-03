import {
    chmodSync,
    existsSync,
    linkSync,
    mkdirSync,
    rmSync,
    statSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { answered, endedWithin, entry } from './__setup__/entry.ts';
import { homedUnder, inventory, moved } from './__setup__/home.ts';

const homes: string[] = [];
const listeners: Bun.UnixSocketListener<undefined>[] = [];

afterAll(() => {
    for (const listener of listeners) {
        listener.stop(true);
    }
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// value: the place of an engine in a home made for the proof, which the home alone sets: the root of state under it,
// the folder of the program's state in that root, its socket and its lock, and the folder of the program's data with
// the folder of its machines inside it.
type Place = {
    readonly data: string;
    readonly home: string;
    readonly lock: string;
    readonly machines: string;
    readonly root: string;
    readonly socket: string;
    readonly state: string;
};

function placed(): Place {
    const home = homedUnder(homes);
    const root = join(home, '.local', 'state');
    const state = join(root, 'spwn-next');
    const data = join(home, '.local', 'share', 'spwn-next');
    return {
        data,
        home,
        lock: join(state, 'engine.lock'),
        machines: join(data, 'vms'),
        root,
        socket: join(state, 'engine.sock'),
        state,
    };
}

// value: what the engine says when its socket is not in a folder of its own, when it has no place to answer on, and
// when another engine answers at its place.
const foreign = (subject: string): string =>
    `a folder the engine works in is not spwn-next's own: ${subject}\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n`;
const unplaced = (said: string): string =>
    `the engine has no place to answer on${said}\n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n`;
const held = (said: string): string =>
    `another engine answers on this socket: ${said}\n  repair: quit the Spwn Next that holds it, or wait for it to end, then open it again\n`;

// value: the variable that keeps the Bun running the engine's entry from writing its cache of transpiled files in the
// home, which the built program never writes: the proof reads every path of the home.
const uncached = { BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' } as const;

// value: the engine's entry run to its end in a home, its stdin at its end from the start, with the variables added.
function refusedIn(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): { exit: number; stderr: string; stdout: string } {
    const run = Bun.spawnSync([process.execPath, entry], {
        env: { ...adds, ...uncached, HOME: home },
        stdin: 'ignore',
        timeout: 10_000,
    });
    return { exit: run.exitCode, stderr: run.stderr.toString(), stdout: run.stdout.toString() };
}

// value: the engine's entry started in a home, its stdin held, with the variables added.
function opened(
    home: string,
    adds: Readonly<Record<string, string>> = {},
): Bun.Subprocess<'pipe', 'ignore', 'pipe'> {
    return Bun.spawn([process.execPath, entry], {
        cwd: home,
        env: { ...adds, ...uncached, HOME: home },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
}

// value: the pid in the status the command line tells as data once an engine answers in this home.
async function pidOf(home: string): Promise<unknown> {
    const said = await answered(home);
    const read: unknown = JSON.parse(said.stdout);
    const data: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'data') : undefined;
    return typeof data === 'object' && data !== null ? Reflect.get(data, 'pid') : undefined;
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

// value: whether the process of that pid is alive.
function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: a socket another program answers on, in a folder of its own at 0700, which no engine holds the lock of.
function listening(socket: string): number {
    mkdirSync(dirname(socket), { mode: 0o700, recursive: true });
    listeners.push(
        Bun.listen({
            socket: {
                data: () => undefined,
                open: (connection) => {
                    connection.end();
                },
            },
            unix: socket,
        }),
    );
    return statSync(socket).ino;
}

// value: a folder elsewhere in the home, made as given, and its path.
function elsewhere(home: string, ...names: readonly string[]): string {
    const folder = join(home, 'elsewhere', ...names);
    mkdirSync(folder, { mode: 0o700, recursive: true });
    return folder;
}

// value: what the system says of a folder of state the door cannot be loaded from, and of a root of state that is a
// link (`specs/port/divergences.md`, "The engine's start").
const unloaded = (p: Place, what: string): string =>
    `${p.state}: refused: the door is loaded from a folder of this user's alone, and ${p.state} is ${what}`;
const linked = (p: Place): string =>
    `${p.state}: refused: every folder that holds the engine's state is its user's or root's, and no one else may write in it, and ${p.root} is a link`;

// value: the cases whose folder of state is the engine's own at 0700, where its door's folder is left, empty, before
// its lock is judged (`specs/port/divergences.md`, "The files left").
const lockOfItsOwn: ReadonlySet<string> = new Set(['hard', 'lock']);

// value: what a start refused at its socket may leave in its own folder of state: its lock, made empty, and its
// door's folder, empty (`specs/port/divergences.md`, "The files left").
const leftBehind = (name: string): boolean =>
    ['.local/state/spwn-next/door', '.local/state/spwn-next/engine.lock'].includes(name);

function folder(p: Place, mode: number): void {
    mkdirSync(p.state, { mode: 0o700, recursive: true });
    chmodSync(p.state, mode);
}

describe('program', () => {
    test('testTheEngineEndsWithItsStdin: the parent closes the pipe, and the engine is gone within two seconds, cleanly, its socket removed and its place free', async () => {
        // Given - an engine opened in a home, its stdin held, then let go
        const p = placed();
        const engine = opened(p.home);
        const pid = await pidOf(p.home);
        await engine.stdin.end();
        const ended = await endedWithin(engine);
        const left = [alive(engine.pid), existsSync(p.socket)];
        const again = opened(p.home);
        const pidAgain = await pidOf(p.home);
        await again.stdin.end();

        // Then - it ended well, gone with its socket, and another engine takes its place at once
        expect([pid, ended, left, pidAgain, await endedWithin(again)]).toStrictEqual([
            engine.pid,
            0,
            [false, false],
            again.pid,
            0,
        ]);
    }, 20_000);

    test('testASecondEngineIsRefusedTheSocket: a second engine on the same place names the pid that holds the socket and exits as refused, and the first keeps its socket and answers', async () => {
        // Given - an engine that answers in a home, then a second started there
        const p = placed();
        const first = opened(p.home);
        const pid = await pidOf(p.home);
        const before = statSync(p.socket).ino;
        const second = refusedIn(p.home);
        const still = [statSync(p.socket).ino, await answers(p.socket)];
        await first.stdin.end();

        // Then - the second is refused by the first's pid, and the first's socket is the same file, still answering
        expect([second, still, await endedWithin(first)]).toStrictEqual([
            { exit: 2, stderr: held(`${p.socket}: pid ${String(pid)}`), stdout: '' },
            [before, true],
            0,
        ]);
    }, 20_000);

    test('testASocketThatAnswersIsNeverTaken: a socket another program answers on at the place refuses the engine, which leaves it the same file still answering, and writes no pid in its lock', async () => {
        // Given - a socket another program answers on, at the engine's place, and no engine holding the lock
        const p = placed();
        const answering = listening(p.socket);
        const before = inventory(p.home);
        const run = refusedIn(p.home);
        const lock = statSync(p.lock, { throwIfNoEntry: false });

        // Then - refused with no pid, the socket the same and answering, nothing moved but the lock made empty
        expect([
            run,
            statSync(p.socket).ino,
            await answers(p.socket),
            moved(before, inventory(p.home), leftBehind),
            lock === undefined || lock.size === 0,
        ]).toStrictEqual([
            { exit: 2, stderr: held(p.socket), stdout: '' },
            answering,
            true,
            [],
            true,
        ]);
    });

    test.each([
        ['a file', (socket: string): void => writeFileSync(socket, 'mine\n', { mode: 0o600 })],
        [
            'a folder',
            (socket: string): void => {
                mkdirSync(socket, { mode: 0o700 });
                writeFileSync(join(socket, 'mine'), 'mine\n', { mode: 0o600 });
            },
        ],
    ] as const)(
        'testWhatIsNoSocketIsLeft: %s at the socket place refuses the engine, which leaves it as it was',
        (_what, lay) => {
            // Given - the folder of the state made, and what is no socket laid at the socket's place
            const p = placed();
            mkdirSync(p.state, { mode: 0o700, recursive: true });
            lay(p.socket);
            const before = inventory(p.home);
            const run = refusedIn(p.home);
            const lock = statSync(p.lock, { throwIfNoEntry: false });

            // Then - unplaced, naming what stands there, and the home as it was but the lock made empty
            expect([
                run,
                moved(
                    before,
                    inventory(p.home),
                    leftBehind,
                ),
                lock === undefined || lock.size === 0,
            ]).toStrictEqual([
                { exit: 1, stderr: unplaced(`: ${p.socket}: not a socket`), stdout: '' },
                [],
                true,
            ]);
        },
    );

    test.each([
        [
            'state',
            'the folder of its state, a link to a folder elsewhere',
            (p: Place): string => {
                mkdirSync(p.root, { mode: 0o700, recursive: true });
                symlinkSync(elsewhere(p.home, 'state'), p.state);
                return unloaded(p, 'a link');
            },
        ],
        [
            'file',
            'the folder of its state, a file',
            (p: Place): string => {
                mkdirSync(p.root, { mode: 0o700, recursive: true });
                writeFileSync(p.state, 'mine\n', { mode: 0o600 });
                return unloaded(p, 'no folder');
            },
        ],
        [
            'beside',
            'the root of state, a link to a folder elsewhere, a spwn-next made inside it',
            (p: Place): string => {
                const to = elsewhere(p.home, 'spwn-next');
                mkdirSync(dirname(p.root), { mode: 0o700, recursive: true });
                symlinkSync(dirname(to), p.root);
                return linked(p);
            },
        ],
        [
            'into',
            'the root of state, a link to a folder elsewhere that holds a spwn-next',
            (p: Place): string => {
                const to = elsewhere(p.home, 'theirs', 'spwn-next');
                mkdirSync(dirname(p.root), { mode: 0o700, recursive: true });
                symlinkSync(dirname(to), p.root);
                return linked(p);
            },
        ],
        [
            'lock',
            'its lock, a link to a file elsewhere',
            (p: Place): string => {
                const theirs = join(elsewhere(p.home), 'engine.lock');
                writeFileSync(theirs, '', { mode: 0o600 });
                folder(p, 0o700);
                symlinkSync(theirs, p.lock);
                return `${p.state}: refused: ${p.lock} is a link`;
            },
        ],
        [
            'hard',
            'its lock, a hard link to a file elsewhere',
            (p: Place): string => {
                const theirs = join(elsewhere(p.home), 'engine.lock');
                writeFileSync(theirs, '', { mode: 0o600 });
                folder(p, 0o700);
                linkSync(theirs, p.lock);
                return `${p.state}: refused: ${p.lock} is not a lock of its own`;
            },
        ],
        [
            'open',
            'the folder of its state, open to others at 0755',
            (p: Place): string => {
                folder(p, 0o755);
                return unloaded(p, 'open to others, mode 0755');
            },
        ],
        [
            'group',
            'the folder of its state, open to its group at 0710',
            (p: Place): string => {
                folder(p, 0o710);
                return unloaded(p, 'open to others, mode 0710');
            },
        ],
        [
            'machines',
            'the folder of its machines, a link to a folder of machines elsewhere',
            (p: Place): string => {
                const theirs = join(p.home, 'machines');
                mkdirSync(join(theirs, 'dev'), { mode: 0o700, recursive: true });
                mkdirSync(p.data, { mode: 0o700, recursive: true });
                symlinkSync(theirs, p.machines);
                return `${p.data}: vms is a link, or no folder`;
            },
        ],
        [
            'data',
            'the folder of its data, a link to a folder elsewhere',
            (p: Place): string => {
                const theirs = join(p.home, 'data');
                mkdirSync(join(theirs, 'vms'), { mode: 0o700, recursive: true });
                mkdirSync(dirname(p.data), { mode: 0o700, recursive: true });
                symlinkSync(theirs, p.data);
                return `${p.data}: refused: the engine works in a folder of its user's alone, at mode 0700, and ${p.data} is a link, or no folder`;
            },
        ],
        [
            'shared',
            'the folder of its machines, open to others at 0755',
            (p: Place): string => {
                mkdirSync(p.machines, { mode: 0o700, recursive: true });
                chmodSync(p.machines, 0o755);
                return `${p.data}: vms is not yours alone with mode 0700`;
            },
        ],
    ] as const)(
        'testAFolderOfAnothers: %s, %s, refuses the engine before any effect, every path of the home left as it was',
        (name, _does, lay) => {
            // Given - a home where that stands at the engine's place
            const p = placed();
            const subject = lay(p);
            const before = inventory(p.home);
            const run = refusedIn(p.home);
            const left = moved(
                before,
                inventory(p.home),
                (path) => lockOfItsOwn.has(name) && path === '.local/state/spwn-next/door',
            );

            // Then - refused as foreign, naming it, and the home the same to the byte
            expect([run, left]).toStrictEqual([
                { exit: 2, stderr: foreign(subject), stdout: '' },
                [],
            ]);
        },
    );

    test('testNoPlaceComesFromOutside: a variable that once named its socket and the root of state the system may name are ignored, and the engine opens under the home, writing nothing where they lead', async () => {
        // Given - a folder elsewhere in the home, named by both variables, and an engine opened with them
        const p = placed();
        const theirs = elsewhere(p.home, 'theirs');
        mkdirSync(join(theirs, 'spwn-next'), { mode: 0o700 });
        const before = inventory(theirs);
        const engine = opened(p.home, {
            SPWN_ENGINE_SOCKET: join(theirs, 'spwn-next', 'engine.sock'),
            XDG_STATE_HOME: theirs,
        });
        const pid = await pidOf(p.home);
        const there = await answers(p.socket);
        await engine.stdin.end();

        // Then - it answered at the home's own place, and the folder elsewhere is as it was
        expect([pid, there, moved(before, inventory(theirs)), await endedWithin(engine)]).toStrictEqual([
            engine.pid,
            true,
            [],
            0,
        ]);
    }, 20_000);

    test('testAnUncleanHomeIsRefused: a home that is not written clean gives the engine no place, refused before any effect', () => {
        // Given - a home named through a folder and its `..`
        const p = placed();
        mkdirSync(join(p.home, 'away'), { mode: 0o700 });
        const before = inventory(p.home);
        const run = refusedIn(`${join(p.home, 'away')}/..`);

        // Then - unplaced, and the home the same to the byte
        expect([run, moved(before, inventory(p.home))]).toStrictEqual([
            { exit: 1, stderr: unplaced(''), stdout: '' },
            [],
        ]);
    });

    test('testAHomeTooLongForTheSocketIsRefused: a home that puts the socket at 104 bytes refuses the engine before it makes anything, and one byte shorter opens it', () => {
        // Given - two homes under one folder, whose sockets would be 104 and 103 bytes long
        const under = homedUnder(homes);
        const tail = '/.local/state/spwn-next/engine.sock'.length;
        const [long, short] = [104, 103].map((bytes) => {
            const home = join(under, 'h'.repeat(bytes - tail - under.length - 1));
            mkdirSync(home, { mode: 0o700 });
            return home;
        });
        if (long === undefined || short === undefined) {
            throw new Error('two homes were made');
        }
        const socket = join(long, '.local', 'state', 'spwn-next', 'engine.sock');
        const before = inventory(long);
        const refused = refusedIn(long);
        const left = moved(before, inventory(long));
        const opens = refusedIn(short);

        // Then - the long one unplaced by the bytes of its socket and left as it was, the short one opened and ended well
        expect([socket.length, refused, left, [opens.exit, opens.stderr]]).toStrictEqual([
            104,
            {
                exit: 1,
                stderr: unplaced(`: ${socket}: 104 bytes, and a socket's path holds fewer`),
                stdout: '',
            },
            [],
            [0, ''],
        ]);
    });
});
