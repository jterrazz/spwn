import type { System } from '@spwn/core/engine/extensiontest';
import { chmodSync, closeSync, existsSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, laid } from './homes.ts';

export const xcodeFolder = 'Library/Developer/Xcode/DerivedData';
export const npmFolder = '.npm/_cacache';

const mac = process.platform === 'darwin';

// value: the list of open files of a Mac, as a tool of the proof calls it.
const lsof = '/usr/sbin/lsof "$@"';

const locks: string[] = [];

const half =
    'Filesystem 1024-blocks    Used Available Capacity Mounted on\n/dev/disk1   10485760 5242880   5242880      50% /\n';

// value: a home of the proof that keeps the three caches, and beside each a file of the owner's no free names.
export function cachesHome(): string {
    return laid({
        '.cache/tool/a': 'a',
        '.cached/mine': 'mine',
        '.npm/_cacache/index': 'index',
        '.npm/_logs/mine.log': 'mine',
        'Library/Developer/Xcode/DerivedData/App/x': 'x',
        'Library/Developer/Xcode/UserData/mine': 'mine',
    });
}

// value: the files of the owner in that home, which every free leaves.
export const neighbours = [
    '.cached/mine',
    '.npm/_logs/mine.log',
    'Library/Developer/Xcode/UserData/mine',
];

// value: a folder below a home whose files its user can no longer remove, until the proof ends.
export function lock(home: string, folder: string): void {
    const at = join(home, folder);
    chmodSync(at, 0o500);
    locks.push(at);
}

// invariant: every lock is lifted and every home of the proof is removed.
export function unlocked(): void {
    for (const at of locks.splice(0)) {
        if (existsSync(at)) {
            chmodSync(at, 0o700);
        }
    }
    cleared();
}

// value: a system whose every command is run by this computer's own shell with that home, from the root of its disk;
// its home and its disk alone are told, the disk by the answer given, half full when none is.
export function shellOf(home: string, disk = half, path = '/usr/bin:/bin'): System {
    return {
        boot: () => ({
            run: (argv) => {
                if (argv[0] === 'df') {
                    return { exit: disk === '' ? 1 : 0, stderr: '', stdout: disk };
                }
                if (argv.join(' ') === 'printenv HOME') {
                    return { exit: 0, stderr: '', stdout: `${home}\n` };
                }
                const done = Bun.spawnSync([...argv], {
                    cwd: '/',
                    env: { HOME: home, PATH: path },
                    stderr: 'pipe',
                    stdout: 'pipe',
                });
                return {
                    exit: done.exitCode ?? -1,
                    stderr: done.stderr.toString(),
                    stdout: done.stdout.toString(),
                };
            },
        }),
        name: 'shell',
    };
}

const holders: Bun.Subprocess[] = [];

// value: a program of the proof, `sleep`, that holds a file open until the proof ends it.
export function holding(at: string): void {
    const file = openSync(at, 'r');
    holders.push(Bun.spawn(['sleep', '600'], { stdin: file, stdout: 'ignore' }));
    closeSync(file);
}

export async function released(): Promise<void> {
    for (const holder of holders.splice(0)) {
        holder.kill();
        await holder.exited;
    }
}

// value: a program of the proof that works in a folder and holds no file of it open.
export function working(folder: string): void {
    holders.push(Bun.spawn(['sleep', '600'], { cwd: folder, stdout: 'ignore' }));
}

const hides = [
    'import ctypes, sys, time',
    'ctypes.CDLL(None).prctl(4, 0, 0, 0, 0)',
    'kept = open(sys.argv[1])',
    'print("ready", flush=True)',
    'time.sleep(600)',
].join('\n');

// value: a program of the proof that hides its open files from its user, and where a shell finds the tools of the look: on
// Linux one that holds the file open, as Linux lets it; on a Mac, where no program can, a list that names one with no file.
export async function hiding(at: string): Promise<string> {
    if (mac) {
        return tools({ lsof: `echo p1; echo cghost\n${lsof}` });
    }
    const holder = Bun.spawn(['python3', '-c', hides, at], { stdout: 'pipe' });
    holders.push(holder);
    await holder.stdout.getReader().read();
    return '/usr/bin:/bin';
}

function tools(written: Readonly<Record<string, string>>): string {
    const folder = laid({});
    for (const [name, script] of Object.entries(written)) {
        writeFileSync(join(folder, name), `#!/bin/sh\n${script}\n`, { mode: 0o700 });
    }
    return `${folder}:/usr/bin:/bin`;
}

// value: where a shell finds an `id` that names a user with no program on Linux, so what other programs of this computer
// hide is not said in a proof of what one of its own holds, and a list of open files that on a Mac asks of the programs
// of this proof alone, its group, never of every program of a busy computer.
export function alone(): string {
    return tools({
        ...(mac && {
            lsof: 'exec /usr/sbin/lsof -g "$(/bin/ps -o pgid= -p $$ | /usr/bin/tr -d " ")" "$@"',
        }),
        id: '[ ! -d /proc/self/fd ] || { echo 4294967294; exit; }\nexec /usr/bin/id "$@"',
    });
}

// value: a tool that writes a word in the file `told` beside it.
const tell = (word: string): string => `echo "${word}" >> "\${0%/*}/told"`;

// value: a `sleep` that says how long it was asked and ends at once, so a proof of a pause waits for none.
const pausing = { sleep: tell('pause $1') };

// value: the ways a look is cut short: an `id` that fails, and each of two tools ended by a signal once it wrote: its
// listings on Linux, the list of open files and what bounds it on a Mac.
export function cut(): readonly string[] {
    const ends: readonly Readonly<Record<string, string>>[] = mac
        ? [{ lsof: `${lsof}\nkill -9 $$` }, { perl: '/usr/bin/perl "$@"\nkill -9 $$' }]
        : [{ grep: '/usr/bin/grep "$@"\nkill -9 $$' }, { ls: '/bin/ls "$@"\nkill -9 $$' }];
    return [{ id: 'exit 1' }, ...ends].map((one) => tools({ ...one, ...pausing }));
}

// value: where a shell finds, before the ones of this computer, tools of a look that show nothing, each told.
export function blinded(): string {
    return tools({ ls: `[ "$1" != -l ] || ${tell('look')}`, perl: tell('look'), ...pausing });
}

// value: what the tools at the head of that path told, in order.
export function toldBy(path: string): readonly string[] {
    const [folder = ''] = path.split(':');
    return readFileSync(join(folder, 'told'), 'utf8').trim().split('\n');
}

// value: what the looks at so many folders tell when none can: on Linux each is made again after a second, on a Mac once.
export function looks(folders: number): readonly string[] {
    const each = existsSync('/proc/self/fd') ? ['look', 'pause 1', 'look'] : ['look'];
    return Array.from({ length: folders }, () => each).flat();
}
