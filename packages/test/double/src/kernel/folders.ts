import { without } from '../fs/modes.ts';
import { refuse } from '../fs/refusal.ts';
import { bits, entry } from './checks.ts';
import { absent, searched, took } from './way.ts';
import type { Doorway } from './way.ts';

export function mkdirat(way: Doorway, dir: number, written: string, mode: number): void {
    const name = entry(written);
    const perm = bits(mode);
    const folder = searched(way, dir);
    absent(way, folder, name);
    const owner = way.descriptors.owner(folder, way.actor);
    const made = way.files.made('folder', without(perm, way.actor.umask) % 0o1000, owner, folder);
    way.files.add(folder, name, made);
}

function kindRefused(isFolder: boolean, asFolder: boolean, darwin: boolean): string | undefined {
    if (isFolder === asFolder) {
        return undefined;
    }
    if (asFolder) {
        return 'ENOTDIR';
    }
    return darwin ? 'EPERM' : 'EISDIR';
}

// invariant: a name is taken away with leave to write its folder, a folder only as a folder and only once empty, any
// other kind never as one; Darwin refuses a folder taken as a file (EPERM) and any other kind taken as a folder
// (ENOTDIR) before it asks for leave, Linux after (EISDIR, ENOTDIR).
export function unlinkat(way: Doorway, dir: number, written: string, flags: number): void {
    const name = entry(written);
    const { files, numbers } = way;
    if (flags !== 0 && flags !== numbers.AT_REMOVEDIR) {
        refuse('EINVAL');
    }
    const folder = searched(way, dir);
    files.unsticky(folder, 'a name taken away');
    const inode = files.entry(folder, name) ?? refuse('ENOENT');
    const isFolder = files.inode(inode).kind === 'folder';
    const wrong = kindRefused(isFolder, flags !== 0, files.caseless);
    if (wrong !== undefined && files.caseless) {
        refuse(wrong);
    }
    if (!files.may(folder, way.actor, 2)) {
        refuse('EACCES');
    }
    if (wrong !== undefined) {
        refuse(wrong);
    }
    if (isFolder && Object.keys(files.inode(inode).entries).length > 0) {
        refuse('ENOTEMPTY');
    }
    took(way, isFolder ? 'folder' : 'file');
    files.drop(folder, name);
    files.unnamed(inode);
}

// invariant: a folder is listed through a file opened anew from the descriptor, so it is searched and read with leave
// to, and its names are said without `.` and `..`; a folder taken away while held is listed, as holding nothing.
export function readdir(way: Doorway, fd: number): readonly string[] {
    const folder = searched(way, fd);
    if (!way.files.may(folder, way.actor, 4)) {
        refuse('EACCES');
    }
    const node = way.files.inode(folder);
    if (node.removed) {
        took(way, 'removed');
    }
    return Object.keys(node.entries);
}
