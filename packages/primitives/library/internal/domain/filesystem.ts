import { errInvalid } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';

// value: a path written with `/` at its shortest: one `/` between names, no `.`, no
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

// invariant: a path of a tree: names joined by `/`, none empty, `.` or `..`, with no
// `/` before or after; `.` alone is the root. Nothing else names a path of a tree, so nothing climbs out of one.
export function validPath(path: string): boolean {
    if (path === '.') {
        return true;
    }
    return path.split('/').every((name) => name !== '' && name !== '.' && name !== '..');
}

// value: two paths of a tree joined.
export function joined(folder: string, name: string): string {
    return clean(`${folder}/${name}`);
}

// invariant: a tree below one of its folders: the folder must be a path of the tree, and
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

// invariant: a folder of this Mac is named by an absolute path at its shortest: no `.` or `..` step, no `/` doubled or
// after it, never `/` alone, and no control character.
export function placed(path: string): boolean {
    let control = false;
    for (let at = 0; at < path.length; at += 1) {
        const code = path.codePointAt(at) ?? 0;
        control ||= code < 0x20 || code === 0x7f;
    }
    return path.startsWith('/') && path !== '/' && clean(path) === path && !control;
}
