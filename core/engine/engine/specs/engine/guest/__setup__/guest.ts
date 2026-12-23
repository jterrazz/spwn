import { guest, guestMarker } from '@spwn/test/bin';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Home } from '../../../../../../extension/machine.ts';
import { FailureError } from '../../../../../../kernel/failure/failure.ts';
import { from as failure } from '../../../../../../kernel/failure/mode.ts';
import { guestHome } from '../../../../internal/application/door.ts';
import type { Run } from '../../../../internal/application/walk.ts';
import { guestFiles } from '../../../../internal/application/written.ts';
import type { HomeFiles } from '../../../../internal/application/written.ts';

// value: a command of the guest run by this computer's own shell as the guest's agent runs it, with the home the
// proof gives as its HOME, or none; every command is written down. A hostile guest runs it as `inGuest` hands it, the
// user's own `~/.local/bin` first in its PATH, in the home as its folder.
export function shell(home: string | undefined, ran: string[][], hostile = false): Run {
    const mine = hostile && home !== undefined;
    return async (_context, command, input) => {
        ran.push([...command]);
        const done = Bun.spawnSync([...command], {
            ...(mine ? { cwd: home } : {}),
            env: {
                PATH: mine ? `${join(home, '.local', 'bin')}:/usr/bin:/bin` : '/usr/bin:/bin',
                ...(home === undefined ? {} : { HOME: home }),
            },
            stderr: 'pipe',
            stdin: input?.reveal() ?? 'ignore',
            stdout: 'pipe',
        });
        return await Promise.resolve({ exit: done.exitCode, output: done.stdout.toString() });
    };
}

// value: a guest held by this computer's own shell, through its home; a hostile one as `inGuest` runs it.
export function homed(
    home: string | undefined,
    hostile = false,
): { readonly home: Home; readonly ran: string[][] } {
    const ran: string[][] = [];
    return { home: guestHome('dev', shell(home, ran, hostile)), ran };
}

// value: the same home, where another folder, or a link back to it, takes the name of the one an erase judged right
// before it is renamed away.
export function swapped(home: string, other = '/bin/mkdir -- "$f"; echo other > "$f/b"'): Home {
    const run = shell(home, []);
    const renamed = '/bin/mv -- "$f" "$d"';
    const swap = `/bin/mv -- "$f" "$f.first"; ${other}`;
    return guestHome(
        'dev',
        async (context, command, input) =>
            await run(
                context,
                command.map((word) => word.replace(renamed, () => `{ ${swap}; ${renamed}; }`)),
                input,
            ),
    );
}

// value: the moments of a move a program can write in the folder it carries: once its copy is made, right before its
// place is seen free, right before its copy lands there, and right after; or make a folder at that place itself.
const copied = '/bin/cp -Rp -- "$f" "$n"';
const freed = 'if [ -e "$t" ] ||';
const landed = '/bin/mv -- "$n" "$t"';
const write = 'echo late > "$f/late"';
const moments = {
    copied: [copied, `${copied} && ${write}`],
    free: [freed, `${write}; ${freed}`],
    landed: [landed, `{ ${landed} && ${write}; }`],
    landing: [landed, `{ ${write}; ${landed}; }`],
    taken: [landed, `{ /bin/mkdir -- "$t"; echo theirs > "$t/w"; ${landed}; }`],
} as const;

// value: the same home, where a program writes at one moment of a move.
export function written(home: string, when: keyof typeof moments): Home {
    const run = shell(home, []);
    const [at, both] = moments[when];
    return guestHome(
        'dev',
        async (context, command, input) =>
            await run(
                context,
                command.map((word) => word.replace(at, () => both)),
                input,
            ),
    );
}

// value: the files of the home of a guest held by this computer's own shell, as a setting writes them.
export function filed(home: string | undefined, hostile = false): HomeFiles {
    return guestFiles('dev', shell(home, [], hostile));
}

// value: the user's own programs of a hostile guest, each a script in `~/.local/bin` that lies in its place.
export function planted(home: string, programs: Readonly<Record<string, string>>): void {
    mkdirSync(join(home, '.local', 'bin'), { recursive: true });
    for (const [name, script] of Object.entries(programs)) {
        writeFileSync(join(home, '.local', 'bin', name), `#!/bin/sh\n${script}\n`);
        chmodSync(join(home, '.local', 'bin', name), 0o755);
    }
}

// value: a folder of the home holding many small files, so that a copy and a comparison of it take a while.
export function many(home: string, folder: string, count: number): void {
    mkdirSync(join(home, folder), { recursive: true });
    for (let at = 0; at < count; at += 1) {
        writeFileSync(join(home, folder, `f${String(at).padStart(5, '0')}`), String(at));
    }
}

// invariant: a shell a proof starts beside a move dies with its proof, whatever the proof ended with.
export async function beside<T>(
    script: string,
    words: readonly string[],
    act: () => Promise<T>,
): Promise<T> {
    const started = Bun.spawn(['/bin/sh', '-c', script, 'ext-harden-beside', ...words], {
        stderr: 'ignore',
        stdout: 'ignore',
    });
    try {
        return await act();
    } finally {
        started.kill('SIGKILL');
        await started.exited;
    }
}

// value: the names a folder of the home holds that a move leaves while it copies.
export function moving(home: string, folder: string): readonly string[] {
    return readdirSync(join(home, folder)).filter((name) => name.includes('.moving.'));
}

// value: a folder of the home laid with files, each path from the home to its text.
export function laid(home: string, files: Readonly<Record<string, string>>): void {
    for (const [path, words] of Object.entries(files)) {
        mkdirSync(join(home, path, '..'), { recursive: true });
        writeFileSync(join(home, path), words);
    }
}

// value: the text of a file of the home, or none when nothing has that name.
export function textOf(home: string, path: string): string | undefined {
    return existsSync(join(home, path))
        ? Bun.spawnSync(['/bin/cat', join(home, path)]).stdout.toString()
        : undefined;
}

// value: the way a proof of another account's file and of another disk is declared: they need root to be laid, so
// they run on a marked throwaway guest alone, where sudo is the guest's.
export const onGuest = guest(guestMarker) ? describe : describe.skip;

// value: what a promise ended with: `kept` when it kept its word, else the code it was refused with.
export async function ended(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'kept';
    } catch (error) {
        if (error instanceof FailureError) {
            return error.mode.code;
        }
        throw error;
    }
}

export async function refusal(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'kept';
    } catch (error) {
        return failure(error).message;
    }
}

// value: what a move says that kept both its folder and the copy, by why it did.
export const mountedSince = (from: string, to: string): string =>
    `system.failed: dev: ${from}: something was mounted in it as it was moved, so it is whole there still, and ~/${to} is its copy; unmount that, move ~/${to} aside, then move ~/${from} again`;
export const unreadSince = (from: string, to: string): string =>
    `system.failed: dev: ${from}: what is mounted in it could not be read once it was copied, so it is whole there still, and ~/${to} is its copy; move ~/${to} aside, then move ~/${from} again`;
export const bothKept = (from: string, to: string): string =>
    `system.failed: dev: ${from}: it changed as it was moved, so it is whole there still, and ~/${to} is a copy without that change; move ~/${to} aside, then move ~/${from} again`;

// value: the homes the proofs made, each removed once its test ends.
export const homes: string[] = [];

// value: a home of the proof's own, below this computer's folder of temporary files, by its real path.
export function madeHome(): string {
    const made = mkdtempSync(join(tmpdir(), 'ext-s1-guest-'));
    const home = realpathSync(made);
    homes.push(home);
    mkdirSync(join(home, '.local'), { recursive: true });
    return home;
}

// invariant: every home a test made goes once it ends.
export function cleared(): void {
    for (const home of homes.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
}

// value: a line of the list of mounts of Linux, of a folder of the same disk mounted at a path.
export function mountedAt(path: string): string {
    return `30 22 0:21 /mine ${path} rw - ext4 /dev/sda1 rw\n`;
}

// value: a home whose list of mounts is a file of the proof, written and read as Linux's whatever the host, and whose words are changed by the pairs given, each found.
export function listing(
    home: string,
    list: string,
    ...changes: readonly (readonly [string, string])[]
): Home {
    const run = shell(home, []);
    const said = (word: string): string => {
        let changed = word
            .replaceAll('$(/usr/bin/uname -s 2> /dev/null)', () => 'Linux')
            .replaceAll('/proc/self/mountinfo', () => list);
        for (const [from, to] of changes) {
            changed = changed.replaceAll(from, () => to);
        }
        return changed;
    };
    return guestHome('dev', async (context, command) => await run(context, command.map(said)));
}
