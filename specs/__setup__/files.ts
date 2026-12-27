import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Entry = { readonly folder: boolean; readonly name: string };

// value: a tree of files as the rules read it: a file's text by its path from the root, and a folder's entries by
// name, in the order of their names.
export type Files = {
    readonly list: (folder: string) => readonly Entry[];
    readonly read: (path: string) => string | undefined;
};

function byName(left: Entry, right: Entry): number {
    if (left.name === right.name) {
        return 0;
    }
    return left.name < right.name ? -1 : 1;
}

// value: a tree held in memory, a fixture's: each path is a file, and its folders are what its paths go through.
export function filesOf(contents: Readonly<Record<string, string>>): Files {
    const paths = Object.keys(contents);
    return {
        list(folder) {
            const prefix = folder === '' ? '' : `${folder}/`;
            const found = new Map<string, boolean>();
            for (const path of paths.filter((candidate) => candidate.startsWith(prefix))) {
                const [name = '', ...rest] = path.slice(prefix.length).split('/');
                found.set(name, (found.get(name) ?? false) || rest.length > 0);
            }
            return [...found].map(([name, held]) => ({ folder: held, name })).toSorted(byName);
        },
        read: (path) => contents[path],
    };
}

// value: the tree of a checkout, read from the disk below its root.
export function filesOnDisk(root: string): Files {
    return {
        list(folder) {
            try {
                return readdirSync(join(root, folder), { withFileTypes: true })
                    .map((entry) => ({ folder: entry.isDirectory(), name: entry.name }))
                    .toSorted(byName);
            } catch {
                return [];
            }
        },
        read(path) {
            try {
                return readFileSync(join(root, path), 'utf8');
            } catch {
                return;
            }
        },
    };
}

// value: a tree nobody changes while it is judged: each file and each folder of it is read once.
export function readOnce(files: Files): Files {
    const lists = new Map<string, readonly Entry[]>();
    const texts = new Map<string, string | undefined>();
    return {
        list(folder) {
            const found = lists.get(folder) ?? files.list(folder);
            lists.set(folder, found);
            return found;
        },
        read(path) {
            if (!texts.has(path)) {
                texts.set(path, files.read(path));
            }
            return texts.get(path);
        },
    };
}

// value: the folder of every extension of the tree, `packages/extensions/<domain>/<name>`: the ones that hold a
// declaration, domain after domain.
export function extensionFolders(files: Files): readonly string[] {
    const inside = (folder: string): readonly string[] =>
        files
            .list(folder)
            .filter((entry) => entry.folder && entry.name !== 'node_modules')
            .map((entry) => `${folder}/${entry.name}`);
    return inside('packages/extensions')
        .flatMap(inside)
        .filter((path) => files.read(`${path}/extension.yaml`) !== undefined);
}
