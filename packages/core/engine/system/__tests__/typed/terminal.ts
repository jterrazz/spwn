import type { Described } from '../../contract/kernel.ts';
import { Recorded } from '../environment/runner.adapter.ts';

const encoder = new TextEncoder();

// value: Control-D, the key that ends the input of a program, and the keys that end a line.
export const ends = '\u0004';
const last = new RegExp(`[\n${ends}]`, 'u');

// value: the terminal a process is asked at on each system, the characters its queue holds, and another terminal.
export const ours = { linux: '/dev/pts/4', mac: '/dev/ttys004' } as const;
export const rooms = { linux: 4095, mac: 1022 } as const;
export const other = '/dev/ttys009';

// value: the process asked.
const pid = 4242;

function file(dev: bigint, ino: bigint): Described {
    const told = { born: 0n, kind: 'other', mode: 0o620, mtime: 0, nlink: 1, size: 0 } as const;
    return { ...told, dev, ino, rdev: ino, uid: 501 };
}

// value: the names of a computer that has the terminals of both. `/dev/pts` is a disk of its own, so a file of `/dev`
// can have the number of a terminal there, and is another one.
const files: Readonly<Record<string, Described>> = {
    '/dev/pts/3': file(2n, 6n),
    '/dev/pts/4': file(2n, 7n),
    '/dev/tty': file(1n, 5n),
    '/dev/tty7': file(1n, 7n),
    '/dev/ttys004': file(1n, 44n),
    '/dev/ttys009': file(1n, 49n),
};

// value: the terminal of a process handed one that no name of its computer is.
const unnamed = file(3n, 7n);

function names(folder: string): readonly string[] {
    return Object.keys(files)
        .filter((path) => path.startsWith(`${folder}/`))
        .map((path) => path.slice(folder.length + 1))
        .filter((name) => !name.includes('/'));
}

// value: the program that says which terminal controls that process.
function lister(controls: string): Recorded {
    return new Recorded({
        '/bin/ps': ({ args = [] }) => {
            const known = args.join(' ') === `-o tty= -p ${String(pid)}`;
            const output = known ? `${controls.replace('/dev/', '')} \n` : '';
            return { errors: '', exit: 0, output };
        },
    });
}

// value: what a read of so many characters takes off a queue, and what it leaves there: the first line or the start of
// it, nothing until its last key was struck, and no character for the key that ends the input.
function first(queue: string, most: number) {
    const end = queue.search(last) + 1;
    const line = queue.slice(0, Math.min(end, most));
    return {
        line: end === 0 ? undefined : line.replace(ends, ''),
        rest: queue.slice(line.length),
    };
}

// value: what is struck ahead at a terminal, and all that is not the simplest there: the terminal that controls the
// process when it is another one, or none when it is empty; the milliseconds a wait costs at least; an input that has
// ended; the name it was opened by; and whether its account has no right to that name. `queued` says the rest.
export type Struck = {
    readonly ahead?: string;
    readonly controls?: string;
    readonly cost?: number;
    readonly ended?: boolean;
    readonly input?: string;
    readonly late?: number;
    readonly room?: number;
    readonly shut?: boolean;
    readonly slow?: number;
    readonly system?: 'linux' | 'mac';
};

// value: a clock its waits alone move on, one after the other and the nearest first.
function clocked(cost: number) {
    const timers: { readonly at: number; readonly over: (value: undefined) => void }[] = [];
    let now = 0;
    let turn = Promise.resolve();
    const next = async (before: Promise<void>): Promise<void> => {
        await before;
        await Bun.sleep(1);
        const nearest = timers.shift();
        now = Math.max(now + cost, nearest?.at ?? 0);
        nearest?.over(undefined);
    };
    const timer = async (at: number): Promise<void> => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        timers.push({ at, over: resolve });
        timers.sort((one, two) => one.at - two.at);
        turn = next(turn);
        await promise;
    };
    return { now: () => now, timer };
}

// value: the queue of a terminal, which holds `room` characters, the rest of what is struck ahead coming in as the one
// who writes is woken. It gives a line once its last key was struck, by pieces of five characters to a read that waits,
// and no character for the key that ends the input. A read wakes the one who writes, whatever it found, and so does
// letting go. But a Mac wakes them before it empties the queue: when that one held something, they find it full and
// sleep on. So they do behind a line not ended that fills it, where a true Mac drops what they write. Under load, what
// they write comes in `slow` milliseconds after they were woken, and a read, which takes a line as soon as it is there,
// gives it `late` milliseconds after.
function queued(struck: Struck, clock: ReturnType<typeof clocked>) {
    const { ahead = '', ended = false, late = 0, room = 4, slow = 0, system = 'linux' } = struck;
    const waiting: ((line: string) => void)[] = [];
    let left = ahead.slice(room);
    let queue = ahead.slice(0, room);
    let woken = false;
    const taken = (most: number): string | undefined => {
        const { line, rest } = first(queue, most);
        queue = rest;
        return line;
    };
    const strike = (keys: string): void => {
        queue += keys;
        const line = waiting.length > 0 ? taken(5) : undefined;
        if (line !== undefined) {
            waiting.shift()?.(line);
        }
    };
    const comes = async (): Promise<void> => {
        woken = true;
        await (slow > 0 && clock.timer(clock.now() + slow));
        woken = false;
        const free = room - queue.length;
        strike(left.slice(0, free));
        left = left.slice(free);
    };
    const wakes = (): void => {
        if (left !== '' && !woken) {
            void comes();
        }
    };
    const given = async (line: string | undefined) => {
        await (late > 0 && clock.timer(clock.now() + late));
        return line === undefined ? { errno: 35 } : { value: encoder.encode(line) };
    };
    const next = async (): Promise<string> => {
        const { promise, resolve } = Promise.withResolvers<string>();
        waiting.push(resolve);
        strike('');
        wakes();
        return await promise;
    };
    return {
        flushed: (): void => {
            const full = queue !== '';
            queue = '';
            if (system === 'linux' || !full) {
                wakes();
            }
        },
        left: () => left,
        looked: async (most: number) => {
            const line = ended ? '' : taken(most);
            wakes();
            return await given(line);
        },
        strike,
        typed: async () => await given(ended ? '' : await next()),
    };
}

// value: a process asked at that terminal: its kernel, the door and the programs it is handed, how many descriptors it
// left open, and what is still to come. Another terminal it opens has nothing to say.
export function terminal(struck: Struck) {
    const own = ours[struck.system ?? 'linux'];
    const { controls = own, cost = 1, input = own, shut = false } = struck;
    const clock = clocked(cost);
    const queue = queued(struck, clock);
    const reached = (path: string): string => (path === '/dev/tty' ? controls : path);
    const open = new Map([[0, reached(input)]]);
    const isOurs = (fd: number): boolean => open.get(fd) === reached(input);
    const opened = (path: string) => {
        if (shut && path === input) {
            return { errno: 13 };
        }
        if (files[path] === undefined || reached(path) === '') {
            return { errno: 6 };
        }
        const value = Math.max(2, ...open.keys()) + 1;
        open.set(value, reached(path));
        return { value };
    };
    const kernel = {
        boot: {
            close: async (fd: number) =>
                await Promise.resolve(open.delete(fd) ? { value: undefined } : { errno: 9 }),
            fstat: async (fd: number) =>
                await Promise.resolve(fd === 0 ? { value: files[input] ?? unnamed } : { errno: 9 }),
            lstat: async (path: string) => {
                const value = files[path];
                return await Promise.resolve(value === undefined ? { errno: 2 } : { value });
            },
            openFile: async (path: string) => await Promise.resolve(opened(path)),
            read: async (fd: number, most: number) => {
                if (fd === 0) {
                    return await queue.typed();
                }
                return isOurs(fd) ? await queue.looked(most) : { errno: open.has(fd) ? 35 : 9 };
            },
            readdir: async (folder: string) => await Promise.resolve({ value: names(folder) }),
        },
        clock,
        named: (errno: number) => ({ 13: 'EACCES', 35: 'EAGAIN' })[errno] ?? String(errno),
        self: { pid, typed: queue.typed },
    };
    const door = async () =>
        await Promise.resolve({
            tcflush: async (fd: number) => {
                if (isOurs(fd)) {
                    queue.flushed();
                }
                return await Promise.resolve(isOurs(fd) ? { value: undefined } : { errno: 25 });
            },
        });
    const { left, strike } = queue;
    const programs = lister(controls);
    return { door, kernel, left, now: clock.now, open: () => open.size - 1, programs, strike };
}
