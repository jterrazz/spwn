import { dirname, isAbsolute, join } from 'node:path';

import type { Senses } from './life.ts';

// value: whether a mode lets its owner, its group or the others run the file.
function runs(mode: number): boolean {
    return [0o100, 0o10, 0o1].some((bit) => Math.floor(mode / bit) % 2 === 1);
}

// value: the name of the command line in the folder of the engine's program, where its install puts it beside the
// engine (the Makefile's PROGRAMS, `spwn:apps/cli/spwn.bin.ts`).
export const commandLine = 'spwn';

// invariant: the program a folder of the search holds under the name is the first regular file there that someone
// may run, in the order of the folders, a folder that is no absolute path skipped as the system skips it; it is
// this program's own when it is a program of its install, links followed: the file this process runs, or the
// command line its install puts beside it, each known by its device and inode. Nothing is run or written to read it.
export async function firstOf(
    senses: Pick<Senses, 'executable' | 'stat'>,
    name: string,
    search: readonly string[],
): Promise<{ readonly own: boolean; readonly path: string }> {
    const { executable } = senses;
    const installed = await Promise.all(
        (isAbsolute(executable)
            ? [executable, join(dirname(executable), commandLine)]
            : [executable]
        ).map(async (path) => await senses.stat(path)),
    );
    for (const folder of search) {
        if (!isAbsolute(folder)) {
            continue;
        }
        const path = join(folder, name);
        const found = await senses.stat(path);
        if ('value' in found && found.value.kind === 'file' && runs(found.value.mode)) {
            const { dev, ino } = found.value;
            const own = installed.some(
                (one) => 'value' in one && one.value.dev === dev && one.value.ino === ino,
            );
            return { own, path };
        }
    }
    return { own: false, path: '' };
}

// value: what stands under the name in the folder the install links in, and is not this program: a file, a folder, or a
// link, one that leads nowhere among them; empty when the place is free or holds this program's own.
export async function takenIn(
    senses: Pick<Senses, 'executable' | 'lstat' | 'stat'>,
    name: string,
    folder: string,
): Promise<string> {
    const path = join(folder, name);
    if (!isAbsolute(folder) || !('value' in (await senses.lstat(path)))) {
        return '';
    }
    const { own } = await firstOf(senses, name, [folder]);
    return own ? '' : path;
}
