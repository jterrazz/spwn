import type { Files } from '../fs/files.ts';
import { lowBits, without } from '../fs/modes.ts';
import { RefusalError, refuse, refused } from '../fs/refusal.ts';
import { chmodded } from './chmod.ts';
import { unfollowed } from './open.ts';
import { stated } from './stated.ts';
import type { Described } from './stated.ts';
import type { Doorway } from './way.ts';

// value: the most bytes one read is asked for, 16 MiB, as the real kernel bounds it.
const mostRead = 16_777_216;

function whole(given: number, most: number): number {
    return Number.isInteger(given) && given >= 0 && given <= most ? given : refuse('EINVAL');
}

function rooted(path: string): string {
    return path.startsWith('/') ? path : refuse('EINVAL');
}

// value: the path from the root a folder is at, climbing from it by the names its folders hold it by.
export function placeOf(files: Files, folder: number): string {
    const names: string[] = [];
    for (let at = folder; at !== files.state.root;) {
        const above = files.inode(at).parent;
        const held = Object.entries(files.inode(above).entries).find(
            ([, each]) => each === at,
        )?.[0];
        const name = held !== undefined && files.caseless ? files.inode(at).called : held;
        if (name === undefined) {
            refuse('ENOENT');
        }
        names.unshift(name);
        at = above;
    }
    return `/${names.join('/')}`;
}

export function lstat(way: Doorway, path: string): Described {
    const found = way.files.walk(way.files.state.root, path, false, way.actor);
    return stated(way.files, way.numbers, found.inode);
}

export function stat(way: Doorway, path: string): Described {
    const found = way.files.walk(way.files.state.root, rooted(path), true, way.actor);
    return stated(way.files, way.numbers, found.inode);
}

export function realpath(way: Doorway, path: string): string {
    const { files } = way;
    const found = files.walk(files.state.root, rooted(path), true, way.actor);
    if (files.state.system === 'darwin' && !files.may(found.inode, way.actor, 4)) {
        refuse('EACCES');
    }
    if (files.inode(found.inode).kind === 'folder') {
        return placeOf(files, found.inode);
    }
    const above = placeOf(files, found.folder);
    const name = files.caseless ? files.inode(found.inode).called : found.name;
    return above === '/' ? `/${name}` : `${above}/${name}`;
}

export function mkdir(way: Doorway, path: string, mode: number): void {
    const { actor, descriptors, files } = way;
    const { folder, name } = files.parentOf(files.state.root, path, actor);
    if (!files.may(folder, actor, 1)) {
        refuse('EACCES');
    }
    if (files.entry(folder, name) !== undefined) {
        refuse('EEXIST');
    }
    files.addable(folder, actor);
    const perm = lowBits(mode % 0o1_0000);
    const made = files.made(
        'folder',
        without(perm, actor.umask),
        descriptors.owner(folder, actor),
        folder,
    );
    files.add(folder, name, made);
}

export function openExclusive(way: Doorway, path: string, mode: number): number {
    const { actor, descriptors, files, numbers } = way;
    const { folder, name } = files.parentOf(files.state.root, path, actor);
    if (files.entry(folder, name) !== undefined) {
        refuse('EEXIST');
    }
    files.addable(folder, actor);
    const perm = without(lowBits(mode % 0o1_0000), actor.umask);
    return descriptors.created({ actor, flags: numbers.O_WRONLY, folder, name, perm });
}

export function openFile(way: Doorway, path: string): number {
    const { numbers } = way;
    const found = way.files.walk(way.files.state.root, rooted(path), false, way.actor);
    if (way.files.inode(found.inode).kind === 'link') {
        refuse('ELOOP');
    }
    return way.descriptors.opened(found.inode, numbers.O_RDONLY + numbers.O_NONBLOCK, way.actor);
}

export function openFolder(way: Doorway, path: string): number {
    const { numbers } = way;
    const flags = numbers.O_RDONLY + numbers.O_DIRECTORY + numbers.O_NOFOLLOW;
    const found = way.files.walk(way.files.state.root, path, false, way.actor);
    unfollowed(way, found.inode, flags);
    return way.descriptors.opened(found.inode, flags, way.actor);
}

export function listed(way: Doorway, path: string): readonly string[] {
    const { files } = way;
    const found = files.walk(files.state.root, path, true, way.actor);
    const node = files.inode(found.inode);
    if (node.kind !== 'folder') {
        refuse('ENOTDIR');
    }
    if (!files.may(found.inode, way.actor, 4)) {
        refuse('EACCES');
    }
    return Object.keys(node.entries);
}

// invariant: a path is taken away as Bun's `rmSync` with force takes it: nothing there is no refusal, a folder is
// refused with the runtime's own code, ERR_FS_EISDIR, a path through a file is refused as Bun 1.5.0 refuses it,
// EFAULT, and anything else loses that name.
export function removed(way: Doorway, path: string): void {
    const { actor, files } = way;
    let folder: number;
    let name: string;
    try {
        ({ folder, name } = files.parentOf(files.state.root, path, actor));
    } catch (error) {
        if (error instanceof RefusalError && error.errno === 'ENOENT') {
            return;
        }
        if (error instanceof RefusalError && error.errno === 'ENOTDIR') {
            refuse('EFAULT');
        }
        throw error;
    }
    const inode = files.entry(folder, name);
    if (inode === undefined) {
        return;
    }
    files.unsticky(folder, 'a name taken away');
    if (files.inode(inode).kind === 'folder') {
        throw new RefusalError('ERR_FS_EISDIR');
    }
    if (!files.may(folder, actor, 2) || !files.may(folder, actor, 1)) {
        refuse('EACCES');
    }
    files.drop(folder, name);
    files.unnamed(inode);
}

// invariant: Bun's `chmodSync` hands the system any mode, and the system keeps its twelve bits alone.
export function chmod(way: Doorway, path: string, mode: number): void {
    const perm = lowBits(mode % 0o1_0000);
    const found = way.files.walk(way.files.state.root, path, true, way.actor);
    chmodded(way, found.inode, perm);
}

export function fchmod(way: Doorway, fd: number, mode: number): void {
    const perm = lowBits(whole(mode, 0o7777));
    chmodded(way, way.descriptors.description(fd).inode, perm);
}

export function fsync(way: Doorway, fd: number): void {
    const { inode } = way.descriptors.description(fd);
    if (way.files.inode(inode).kind === 'fifo') {
        refuse('EINVAL');
    }
}

// invariant: nothing is ever written into a pipe here (a write at a place is refused), so a pipe read is at its end
// while no descriptor writes to it, and would wait while one does: refused at once, as nothing waits (EAGAIN).
function piped(way: Doorway, inode: number): Uint8Array {
    const writer = Object.values(way.files.state.descriptions).some(
        (each) => each.inode === inode && each.writable,
    );
    if (writer) {
        refuse('EAGAIN');
    }
    return new Uint8Array();
}

export function read(way: Doorway, fd: number, count: number, at?: number): Uint8Array {
    const asked = whole(count, mostRead);
    const place = at === undefined ? undefined : whole(at, Number.MAX_SAFE_INTEGER);
    if (asked === 0) {
        return new Uint8Array();
    }
    const description = way.descriptors.description(fd);
    if (!description.readable) {
        refuse('EBADF');
    }
    const node = way.files.inode(description.inode);
    if (node.kind === 'folder') {
        refuse('EISDIR');
    }
    if (node.kind === 'fifo') {
        if (place !== undefined) {
            refuse('ESPIPE');
        }
        return piped(way, description.inode);
    }
    const start = place ?? description.offset;
    const bytes = node.bytes.slice(start, start + asked);
    if (place === undefined) {
        description.offset += bytes.length;
    }
    return Uint8Array.from(bytes);
}

// invariant: a read of no byte asks the system nothing, as Bun's `readSync` answers it at once, whatever the descriptor;
// a write of no byte is asked, and past the end it makes the file no longer.

// invariant: a write puts every byte at the place it is given, the gap before it filled with zeros, and moves no read; a
// file opened to append is never written at a place (EINVAL), as the real kernel refuses it on both systems; a pipe has
// no place (ESPIPE), which Linux says before it asks whether the descriptor writes, Darwin after.
// value: the farthest place a write is proven at, by write/a-write-a-mebibyte-past-the-end-fills-the-gap-with-zeros.
const farthest = 1_048_576;

export function write(way: Doorway, fd: number, bytes: Uint8Array, at: number): number {
    const place = whole(at, Number.MAX_SAFE_INTEGER);
    if (place > farthest) {
        refused('a write past the farthest place a case writes at (a mebibyte)');
    }
    if (way.descriptors.has(fd) && way.descriptors.description(fd).append) {
        refuse('EINVAL');
    }
    const description = way.descriptors.description(fd);
    const node = way.files.inode(description.inode);
    if (node.kind === 'fifo' && way.files.state.system === 'linux') {
        refuse('ESPIPE');
    }
    if (!description.writable) {
        refuse('EBADF');
    }
    if (node.kind === 'fifo') {
        refuse('ESPIPE');
    }
    if (bytes.length === 0) {
        return 0;
    }
    while (node.bytes.length < place) {
        node.bytes.push(0);
    }
    node.bytes.splice(place, bytes.length, ...bytes);
    node.mtime = way.files.tick();
    return bytes.length;
}

export function described(way: Doorway, fd: number): Described {
    return stated(way.files, way.numbers, way.descriptors.description(fd).inode);
}

// value: whether the file a descriptor holds is still the file at a path, no link followed at its end.
export function stillAt(way: Doorway, fd: number, path: string): boolean {
    const found = way.files.walk(way.files.state.root, path, false, way.actor);
    return found.inode === way.descriptors.description(fd).inode;
}
