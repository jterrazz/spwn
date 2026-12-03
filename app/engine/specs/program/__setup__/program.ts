import { createHash } from 'node:crypto';
import {
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    statSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';

import { answered, entry } from '../../../__tests__/__setup__/entry.ts';

const homes: string[] = [];
const listeners: Bun.UnixSocketListener<undefined>[] = [];

// value: the homes and the listeners a file of proofs made, taken away once it ran.
export function cleaned(): void {
    for (const listener of listeners.splice(0)) {
        listener.stop(true);
    }
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}

// value: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
export function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/p'));
    homes.push(home);
    return home;
}

// value: the place of an engine in a home made for the proof, which the home alone sets: the root of state under it,
// the folder of the program's state in that root, its socket and its lock, and the folder of the program's data with
// the folder of its machines inside it.
export type Place = {
    readonly data: string;
    readonly home: string;
    readonly lock: string;
    readonly machines: string;
    readonly root: string;
    readonly socket: string;
    readonly state: string;
};

export function placed(): Place {
    const home = homed();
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

// value: the engine's refusal of a folder not its own, of a start with no place, and of a place another answers on.
export const foreign = (subject: string): string =>
    `a folder the engine works in is not spwn-next's own: ${subject}\n  repair: move aside what stands at that place, then open Spwn again: the engine makes its own folder there\n`;
export const unplaced = (said: string): string =>
    `the engine has no place to answer on${said}\n  repair: set HOME to an absolute path, written clean and short enough that the socket's path holds under 104 bytes, then open Spwn again\n`;
export const held = (said: string): string =>
    `another engine answers on this socket: ${said}\n  repair: quit the Spwn Next that holds it, or wait for it to end, then open it again\n`;

// value: keeps the Bun that runs the engine's entry from writing its cache in the home, as the built program never does.
const uncached = { BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0' } as const;

// value: the engine's entry run to its end in a home, its stdin at its end from the start, with the variables added.
export function refusedIn(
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
export function opened(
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
export async function pidOf(home: string): Promise<unknown> {
    const said = await answered(home);
    const read: unknown = JSON.parse(said.stdout);
    const data: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'data') : undefined;
    return typeof data === 'object' && data !== null ? Reflect.get(data, 'pid') : undefined;
}

// value: whether a socket at that path takes a connection, which is closed at once.
export async function answers(path: string): Promise<boolean> {
    try {
        const connected = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        connected.end();
        return true;
    } catch {
        return false;
    }
}

export function alive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

// value: a socket another program answers on, in a folder of its own at 0700, which no engine holds the lock of.
export function listening(socket: string): number {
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

// value: a folder elsewhere in the home, made with the names given, and its path.
export function elsewhere(home: string, ...names: readonly string[]): string {
    const folder = join(home, 'elsewhere', ...names);
    mkdirSync(folder, { mode: 0o700, recursive: true });
    return folder;
}

// value: what a path of a home is, read to the byte without following a link: its kind and mode, its time of change
// for what is no folder, and the sum of its content for a file.
export function inventory(home: string): ReadonlyMap<string, string> {
    const all = new Map<string, string>();
    const walk = (at: string): void => {
        const stat = lstatSync(at);
        const sum = stat.isFile()
            ? createHash('sha256').update(readFileSync(at)).digest('hex')
            : '';
        const changed = stat.isDirectory() ? '' : String(stat.mtimeMs);
        all.set(relative(home, at), `${String(stat.mode)} ${changed} ${sum}`);
        if (stat.isDirectory()) {
            for (const name of readdirSync(at)) {
                walk(join(at, name));
            }
        }
    };
    walk(home);
    return all;
}

// value: what moved in a home between two inventories, sorted: a path taken before that is gone or changed, or a new
// path the proof did not allow.
export function moved(
    before: ReadonlyMap<string, string>,
    after: ReadonlyMap<string, string>,
    allowed: (name: string) => boolean = () => false,
): readonly string[] {
    const gone = [...before].flatMap(([name, was]) => {
        const now = after.get(name);
        if (now === undefined) {
            return [`${name}: removed`];
        }
        return now === was ? [] : [`${name}: changed`];
    });
    const made = [...after.keys()].flatMap((name) =>
        before.has(name) || allowed(name) ? [] : [`${name}: written`],
    );
    return [...gone, ...made].toSorted();
}

// value: what a refused start leaves in its own state: an empty lock and door folder (divergences, "The files left").
export const leftBehind = (name: string): boolean =>
    ['.local/state/spwn-next/door', '.local/state/spwn-next/engine.lock'].includes(name);
