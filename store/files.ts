import { constants, lstatSync, readdirSync, readFileSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { join } from 'node:path';

// value: the folders of a kind the program carries, as the store writes them: nothing else of its folder is carried,
// neither its zone file, nor its README, nor its specs.
const kinds = ['agents', 'images', 'packs', 'plugins', 'teams', 'templates'];

// value: the files of the store a reader gives: every name in its list, as a path from the store with `/`, and the
// bytes of each.
export type Files = {
    readonly names: () => readonly string[];
    readonly read: (path: string) => Uint8Array;
};

function carried(name: string): boolean {
    return !name.startsWith('.') && !name.startsWith('_');
}

// invariant: a path is a name from the store: no empty step, no `.`, no `..`, no root, no backslash and no NUL, so
// no spelling of it leaves the folder or reaches a file by two names.
function clean(path: string): string[] {
    const steps = path.split('/');
    const refused =
        path.includes('\\') ||
        path.includes('\0') ||
        steps.some((step) => step === '' || step === '.' || step === '..');
    if (refused) {
        throw new Error('it is no clean path inside the store');
    }
    return steps;
}

function entry(path: string): ReturnType<typeof lstatSync> {
    return lstatSync(path, { throwIfNoEntry: false });
}

// invariant: a file the reader gives is in a folder of a kind, carried by name, reached by no link at any step, and a
// regular file: a sentence refuses anything else, and it never repeats the path.
function checked(root: string, path: string): string {
    const steps = clean(path);
    const [kind = ''] = steps;
    if (!kinds.includes(kind) || !steps.every(carried)) {
        throw new Error('it is no file the store carries');
    }
    let at = root;
    for (const step of steps) {
        at = join(at, step);
        const seen = entry(at);
        if (seen?.isSymbolicLink() === true) {
            throw new Error('it goes through a link');
        }
        if (seen === undefined) {
            throw new Error('it is no file the store carries');
        }
    }
    if (entry(at)?.isFile() !== true) {
        throw new Error('it is no file the store carries');
    }
    return at;
}

function listed(root: string, folder: string): string[] {
    if (entry(join(root, folder))?.isDirectory() !== true) {
        return [];
    }
    return readdirSync(join(root, folder), { withFileTypes: true })
        .filter((one: Dirent) => carried(one.name) && !one.isSymbolicLink())
        .flatMap((one: Dirent) => {
            const path = `${folder}/${one.name}`;
            return one.isDirectory() ? listed(root, path) : one.isFile() ? [path] : [];
        });
}

// invariant: the reader of a folder gives the files of the kinds the store carries and nothing else: a path that
// climbs, starts at the root or holds a NUL, a link at any step, a file of no kind and a hidden one are refused, and
// the names list regular files alone.
export function folderOf(root: string): Files {
    return {
        names: () => kinds.flatMap((kind) => listed(root, kind)).toSorted(),
        read: (path) =>
            Uint8Array.from(readFileSync(checked(root, path), { flag: constants.O_NOFOLLOW })),
    };
}
