import { has, without } from '../fs/modes.ts';
import { refuse, unproven } from '../fs/refusal.ts';
import { below, bits, entry, step } from './checks.ts';
import { stated } from './stated.ts';
import type { Stat } from './stated.ts';
import { searched, took } from './way.ts';
import type { Doorway } from './way.ts';

// invariant: a link met at the end of an open that follows none is refused: as no folder when a folder was asked
// (ENOTDIR comes first, on Linux and Darwin alike), else as a link (ELOOP).
export function unfollowed(way: Doorway, inode: number, flags: number): void {
    if (way.files.inode(inode).kind !== 'link') {
        return;
    }
    refuse(has(flags, way.numbers.O_DIRECTORY) ? 'ENOTDIR' : 'ELOOP');
}

// value: the open flags a kernel case names, beside the two bits of the access asked.
const namedFlags = [
    'O_APPEND',
    'O_CREAT',
    'O_DIRECTORY',
    'O_EXCL',
    'O_NOFOLLOW',
    'O_NONBLOCK',
] as const;

// invariant: an open asks one of the three accesses with flags of the named set alone, and never makes a folder nor
// asks O_EXCL without making: any other bit, O_TRUNC by its number among them, is unproven, never answered by guess.
function flagsKnown(way: Doorway, flags: number): void {
    const { numbers } = way;
    let rest =
        Number.isInteger(flags) && flags >= 0 ? flags : unproven(`the open flags ${String(flags)}`);
    for (const name of namedFlags) {
        if (has(rest, numbers[name])) {
            rest -= numbers[name];
        }
    }
    const making = has(flags, numbers.O_CREAT);
    if (
        rest > numbers.O_RDWR ||
        (making && has(flags, numbers.O_DIRECTORY)) ||
        (!making && has(flags, numbers.O_EXCL))
    ) {
        unproven(`the open flags ${flags.toString(8)} (octal), outside the named set`);
    }
}

function reopened(way: Doorway, existing: number, flags: number): number {
    const { descriptors, files, numbers } = way;
    if (has(flags, numbers.O_EXCL)) {
        refuse('EEXIST');
    }
    const { kind } = files.inode(existing);
    if (kind === 'link') {
        refuse('ELOOP');
    }
    if (kind === 'folder' && !files.caseless) {
        refuse('EISDIR');
    }
    return descriptors.opened(existing, flags, way.actor);
}

export function openat(
    way: Doorway,
    dir: number,
    name: string,
    how: { readonly flags: number; readonly mode: number },
): number {
    const { actor, descriptors, files, numbers } = way;
    const { flags } = how;
    flagsKnown(way, flags);
    const making = has(flags, numbers.O_CREAT);
    if (making && !has(flags, numbers.O_NOFOLLOW)) {
        refuse('EINVAL');
    }
    const named = making ? entry(name) : step(name);
    const perm = bits(how.mode);
    const folder = searched(way, dir);
    if (!making) {
        const found = files.walk(folder, named, !has(flags, numbers.O_NOFOLLOW), actor);
        unfollowed(way, found.inode, flags);
        took(way, 'opened');
        return descriptors.opened(found.inode, flags, actor);
    }
    const existing = files.entry(folder, named);
    if (existing !== undefined) {
        took(way, 'opened-existing');
        return reopened(way, existing, flags);
    }
    files.addable(folder, actor);
    took(way, 'created');
    return descriptors.created({
        actor,
        flags,
        folder,
        name: named,
        perm: without(perm, actor.umask),
    });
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
