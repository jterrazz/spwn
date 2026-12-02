import { Refusal } from '../fs/files.ts';
import type { Actor, Files } from '../fs/files.ts';
import type { Numbers } from './numbers.ts';
import { has } from './opened.ts';
import type { Descriptors } from './opened.ts';
import { stated } from './stated.ts';
import type { Stat } from './stated.ts';

function refuse(errno: string): never {
    throw new Refusal(errno);
}

// invariant: the door's own checks, before the system is asked, as `native/door/src/verbs.rs` makes them: a path is
// never empty nor holds a zero byte, a path below a folder never starts at the root, one name is one step, an entry is
// neither `.` nor `..`, and a mode holds the twelve bits alone.
function path(written: string): string {
    return written === '' || written.includes('\0') ? refuse('EINVAL') : written;
}

function below(written: string): string {
    return written.startsWith('/') ? refuse('EINVAL') : path(written);
}

function step(written: string): string {
    return written.includes('/') ? refuse('EINVAL') : path(written);
}

function entry(written: string): string {
    return written === '.' || written === '..' ? refuse('EINVAL') : step(written);
}

export function bits(mode: number): number {
    return Number.isInteger(mode) && mode >= 0 && mode <= 0o7777 ? mode : refuse('EINVAL');
}

// value: what the emulated door's verbs need: the machine's files, the process's descriptors, who it is, and the
// numbers of its system.
export interface Doorway {
    readonly actor: Actor;
    readonly descriptors: Descriptors;
    readonly files: Files;
    readonly numbers: Numbers;
}

// value: the folder a descriptor holds, searched with leave to enter it.
function searched(way: Doorway, dir: number): number {
    const folder = way.descriptors.folder(dir);
    return way.files.may(folder, way.actor, 1) ? folder : refuse('EACCES');
}

// invariant: a link met at the end of an open that follows none is refused: as no folder when a folder was asked
// (ENOTDIR comes first, on Linux and Darwin alike), else as a link (ELOOP).
export function unfollowed(way: Doorway, inode: number, flags: number): void {
    if (way.files.inode(inode).kind !== 'link') {
        return;
    }
    refuse(has(flags, way.numbers.O_DIRECTORY) ? 'ENOTDIR' : 'ELOOP');
}

// value: the mode a link is made at: every bit on Linux, every bit the mask leaves on Darwin.
export function linkMode(system: string, umask: number): number {
    return system === 'darwin' ? 0o777 - (0o777 & umask) : 0o777;
}

export function openat(
    way: Doorway,
    dir: number,
    name: string,
    flags: number,
    mode: number,
): number {
    const { actor, descriptors, files, numbers } = way;
    const making = has(flags, numbers.O_CREAT);
    if (making && !has(flags, numbers.O_NOFOLLOW)) {
        refuse('EINVAL');
    }
    const named = making ? entry(name) : step(name);
    const perm = bits(mode);
    const folder = searched(way, dir);
    if (!making) {
        const found = files.walk(folder, named, !has(flags, numbers.O_NOFOLLOW), actor);
        unfollowed(way, found.inode, flags);
        return descriptors.opened(found.inode, flags, actor);
    }
    const existing = files.entry(folder, named);
    if (existing === undefined) {
        files.addable(folder, actor);
        return descriptors.created(folder, named, perm - (perm & actor.umask), flags, actor);
    }
    if (has(flags, numbers.O_EXCL)) {
        refuse('EEXIST');
    }
    if (files.inode(existing).kind === 'link') {
        refuse('ELOOP');
    }
    if (files.inode(existing).kind === 'folder' && !files.caseless) {
        refuse('EISDIR');
    }
    return descriptors.opened(existing, flags, actor);
}

export function fstatat(way: Doorway, dir: number, written: string, flags: number): Stat {
    const name = below(written);
    if (flags !== 0 && flags !== way.numbers.AT_SYMLINK_NOFOLLOW) {
        refuse('EINVAL');
    }
    const folder = way.descriptors.folder(dir);
    const found = way.files.walk(folder, name, flags === 0, way.actor);
    return stated(way.files, way.numbers, found.inode);
}

function absent(way: Doorway, folder: number, name: string): void {
    if (way.files.entry(folder, name) !== undefined) {
        refuse('EEXIST');
    }
    way.files.addable(folder, way.actor);
}

export function mkdirat(way: Doorway, dir: number, written: string, mode: number): void {
    const name = entry(written);
    const perm = bits(mode);
    const folder = searched(way, dir);
    absent(way, folder, name);
    const owner = way.descriptors.owner(folder, way.actor);
    const made = way.files.made(
        'folder',
        (perm - (perm & way.actor.umask)) % 0o1000,
        owner,
        folder,
    );
    way.files.add(folder, name, made);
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
    const inode = files.entry(folder, name) ?? refuse('ENOENT');
    const { kind } = files.inode(inode);
    if (flags === 0 && kind === 'folder' && files.caseless) {
        refuse('EPERM');
    }
    if (flags !== 0 && kind !== 'folder' && files.caseless) {
        refuse('ENOTDIR');
    }
    if (!files.may(folder, way.actor, 2)) {
        refuse('EACCES');
    }
    if (flags === 0 && kind === 'folder') {
        refuse('EISDIR');
    }
    if (flags !== 0 && kind !== 'folder') {
        refuse('ENOTDIR');
    }
    if (kind === 'folder' && Object.keys(files.inode(inode).entries).length > 0) {
        refuse('ENOTEMPTY');
    }
    files.drop(folder, name);
    files.unnamed(inode);
}

function kindsAgree(way: Doorway, moved: number, replaced: number): void {
    const from = way.files.inode(moved).kind === 'folder';
    const to = way.files.inode(replaced).kind === 'folder';
    if (from && !to) {
        refuse('ENOTDIR');
    }
    if (!from && to) {
        refuse('EISDIR');
    }
}

// invariant: on Darwin a folder put in place of another needs leave to write both, asked before the other is judged
// empty; Linux asks neither when the two names are in one folder.
function replaceable(way: Doorway, moved: number, replaced: number): void {
    const { files } = way;
    kindsAgree(way, moved, replaced);
    if (files.inode(replaced).kind !== 'folder') {
        return;
    }
    if (files.caseless && (!files.may(moved, way.actor, 2) || !files.may(replaced, way.actor, 2))) {
        refuse('EACCES');
    }
    if (Object.keys(files.inode(replaced).entries).length > 0) {
        refuse('ENOTEMPTY');
    }
}

// invariant: on Darwin a rename onto the file the name leads to needs leave to write its folder first; onto another
// name of that file it is then any rename between two names of it, and onto the very entry, in any case; a swap given
// one text twice changes nothing, and two cases of one name is ENOENT; otherwise it needs leave to write a folder it
// names, and changes nothing but the case of that name, exclusive or not, to the one asked unless one text was given
// twice.
function renamedOnDarwin(
    way: Doorway,
    rename: {
        readonly flags: number;
        readonly folder: number;
        readonly from: string;
        readonly fromName: string;
        readonly moved: number;
        readonly replaced: number | undefined;
        readonly same: boolean;
        readonly to: string;
    },
): void {
    const { files } = way;
    const { flags, folder, fromName, moved, replaced, same, to } = rename;
    if (replaced === moved && !files.may(folder, way.actor, 2)) {
        refuse('EACCES');
    }
    if (!same) {
        return;
    }
    if (flags === way.numbers.RENAME_SWAP) {
        if (to === rename.from) {
            return;
        }
        refuse('ENOENT');
    }
    if (files.inode(moved).kind === 'folder' && !files.may(moved, way.actor, 2)) {
        refuse('EACCES');
    }
    if (to === rename.from) {
        return;
    }
    files.drop(folder, fromName);
    files.add(folder, to, moved);
    files.calledBy(moved, to);
}

// invariant: a rename is between two names of the one folder held: it never replaces when asked to be exclusive, trades
// the two when asked to swap, and otherwise puts the file at the new name, in place of what was there when the kinds
// agree; a rename of a file onto a name of its own changes nothing but, on Darwin, the case of that name.
export function renameat(
    way: Doorway,
    dir: number,
    written: readonly [string, string],
    flags: number,
): void {
    const from = entry(written[0]);
    const to = entry(written[1]);
    const { files, numbers } = way;
    if (flags !== 0 && flags !== numbers.RENAME_EXCLUSIVE && flags !== numbers.RENAME_SWAP) {
        refuse('EINVAL');
    }
    const folder = searched(way, dir);
    const moved = files.entry(folder, from) ?? refuse('ENOENT');
    const replaced = files.entry(folder, to);
    const held = files.inode(folder);
    const fromName = files.held(held, from) ?? from;
    const toName = files.held(held, to);
    if (files.caseless) {
        const same = toName === fromName;
        renamedOnDarwin(way, { flags, folder, from, fromName, moved, replaced, same, to });
        if (same) {
            return;
        }
    }
    if (flags === numbers.RENAME_EXCLUSIVE && replaced !== undefined) {
        refuse('EEXIST');
    }
    if (flags === numbers.RENAME_SWAP && replaced === undefined) {
        refuse('ENOENT');
    }
    if (replaced === moved) {
        return;
    }
    if (files.caseless && flags !== numbers.RENAME_SWAP && replaced !== undefined) {
        kindsAgree(way, moved, replaced);
    }
    if (!files.may(folder, way.actor, 2)) {
        refuse('EACCES');
    }
    if (flags === numbers.RENAME_SWAP && replaced !== undefined && toName !== undefined) {
        held.entries[fromName] = replaced;
        held.entries[toName] = moved;
        held.mtime = files.tick();
        files.calledBy(moved, to);
        files.calledBy(replaced, from);
        return;
    }
    if (replaced !== undefined && toName !== undefined) {
        replaceable(way, moved, replaced);
        files.drop(folder, toName);
        files.unnamed(replaced);
    }
    files.drop(folder, fromName);
    files.add(folder, toName ?? to, moved);
    files.calledBy(moved, to);
}

// invariant: the owner alone, or root, sets a file's mode; a group mark is dropped by one who is not of its group.
export function chmodded(way: Doorway, inode: number, mode: number): void {
    const node = way.files.inode(inode);
    if (way.actor.uid !== 0 && node.uid !== way.actor.uid) {
        refuse('EPERM');
    }
    const grouped =
        has(mode, 0o2000) && way.actor.uid !== 0 && !way.actor.groups.includes(node.gid);
    node.perm = grouped ? mode - 0o2000 : mode;
}

export function fchmodat(way: Doorway, dir: number, written: string, mode: number): void {
    const name = entry(written);
    const perm = bits(mode);
    const { numbers } = way;
    const fd = openat(
        way,
        dir,
        name,
        numbers.O_RDONLY + numbers.O_NOFOLLOW + numbers.O_NONBLOCK,
        0,
    );
    const { inode } = way.descriptors.description(fd);
    try {
        chmodded(way, inode, perm);
    } finally {
        way.descriptors.close(fd);
    }
}

export function readlinkat(way: Doorway, dir: number, written: string): string {
    const name = entry(written);
    const folder = searched(way, dir);
    const inode = way.files.entry(folder, name) ?? refuse('ENOENT');
    const node = way.files.inode(inode);
    return node.kind === 'link' ? node.target : refuse('EINVAL');
}

export function symlinkat(way: Doorway, dir: number, written: string, target: string): void {
    const name = entry(written);
    const text = path(target);
    const folder = searched(way, dir);
    absent(way, folder, name);
    const perm = linkMode(way.files.state.system, way.actor.umask);
    const made = way.files.made('link', perm, way.descriptors.owner(folder, way.actor), folder);
    way.files.inode(made).target = text;
    way.files.add(folder, name, made);
}

export function linkat(way: Doorway, dir: number, written: readonly [string, string]): void {
    const from = entry(written[0]);
    const to = entry(written[1]);
    const { files } = way;
    const folder = searched(way, dir);
    const inode = files.entry(folder, from) ?? refuse('ENOENT');
    const darwin = files.state.system === 'darwin';
    if (darwin && files.inode(inode).kind === 'folder') {
        refuse('EPERM');
    }
    absent(way, folder, to);
    if (files.inode(inode).kind === 'folder') {
        refuse('EPERM');
    }
    files.inode(inode).nlink += 1;
    files.add(folder, to, inode);
}

// invariant: a folder is listed through a file opened anew from the descriptor, so it is searched and read with leave
// to, and its names are said without `.` and `..`.
export function readdir(way: Doorway, fd: number): readonly string[] {
    const folder = searched(way, fd);
    if (!way.files.may(folder, way.actor, 4)) {
        refuse('EACCES');
    }
    const node = way.files.inode(folder);
    if (node.removed) {
        refuse('ENOENT');
    }
    return Object.keys(node.entries);
}
