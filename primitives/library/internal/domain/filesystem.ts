import { errInvalid } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';

// value: a path written with `/` at its shortest, as Go's `path.Clean` writes it: one `/` between names, no `.`, no
// name followed by `..`, `..` dropped at the root, `.` for nothing.
export function clean(path: string): string {
    const rooted = path.startsWith('/');
    const kept: string[] = [];
    for (const name of path.split('/')) {
        if (name === '' || name === '.') {
            continue;
        }
        if (name !== '..') {
            kept.push(name);
        } else if (kept.length > 0 && kept.at(-1) !== '..') {
            kept.pop();
        } else if (!rooted) {
            kept.push(name);
        }
    }
    const written = kept.join('/');
    if (rooted) {
        return `/${written}`;
    }
    return written === '' ? '.' : written;
}

// invariant: a path of a tree, as Go's `fs.ValidPath` reads one: names joined by `/`, none empty, `.` or `..`, with no
// `/` before or after; `.` alone is the root. Nothing else names a path of a tree, so nothing climbs out of one.
export function validPath(path: string): boolean {
    if (path === '.') {
        return true;
    }
    return path.split('/').every((name) => name !== '' && name !== '.' && name !== '..');
}

// value: two paths of a tree joined, as Go's `path.Join` joins them.
export function joined(folder: string, name: string): string {
    return clean(`${folder}/${name}`);
}

// invariant: a tree below one of its folders, as Go's `fs.Sub` gives one: the folder must be a path of the tree, and
// every path asked of it must be one too, so nothing it answers lies outside the folder.
export function sub(tree: Filesystem, folder: string): Filesystem {
    if (!validPath(folder)) {
        throw errInvalid;
    }
    if (folder === '.') {
        return tree;
    }
    const below = (path: string): string => {
        if (!validPath(path)) {
            throw errInvalid;
        }
        return joined(folder, path);
    };
    return {
        list: async (context, path) => await tree.list(context, below(path)),
        read: async (context, path) => await tree.read(context, below(path)),
        stat: async (context, path) => await tree.stat(context, below(path)),
    };
}
