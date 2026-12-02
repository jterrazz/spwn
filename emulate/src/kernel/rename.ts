import { refuse } from '../fs/refusal.ts';
import { entry } from './checks.ts';
import { searched, took } from './way.ts';
import type { Doorway } from './way.ts';

interface Rename {
    readonly flags: number;
    readonly folder: number;
    readonly from: string;
    readonly fromName: string;
    readonly moved: number;
    readonly replaced: number | undefined;
    readonly to: string;
    readonly toName: string | undefined;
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
function renamedOnDarwin(way: Doorway, rename: Rename): void {
    const { files } = way;
    const { flags, folder, from, fromName, moved, replaced, to } = rename;
    if (replaced === moved && !files.may(folder, way.actor, 2)) {
        refuse('EACCES');
    }
    if (rename.toName !== fromName) {
        return;
    }
    if (flags === way.numbers.RENAME_SWAP) {
        if (to === from) {
            took(way, 'same');
            return;
        }
        refuse('ENOENT');
    }
    if (files.inode(moved).kind === 'folder' && !files.may(moved, way.actor, 2)) {
        refuse('EACCES');
    }
    if (to === from) {
        took(way, 'same');
        return;
    }
    took(way, 'recased');
    files.drop(folder, fromName);
    files.add(folder, to, moved);
    files.calledBy(moved, to);
}

function allowed(way: Doorway, rename: Rename): boolean {
    const { files, numbers } = way;
    const { flags, moved, replaced } = rename;
    if (flags === numbers.RENAME_EXCLUSIVE && replaced !== undefined) {
        refuse('EEXIST');
    }
    if (flags === numbers.RENAME_SWAP && replaced === undefined) {
        refuse('ENOENT');
    }
    if (replaced === moved) {
        took(way, 'same');
        return false;
    }
    if (files.caseless && flags !== numbers.RENAME_SWAP && replaced !== undefined) {
        kindsAgree(way, moved, replaced);
    }
    if (!files.may(rename.folder, way.actor, 2)) {
        refuse('EACCES');
    }
    return true;
}

function swapped(way: Doorway, rename: Rename, replaced: number, toName: string): void {
    const { files } = way;
    const held = files.inode(rename.folder);
    held.entries[rename.fromName] = replaced;
    held.entries[toName] = rename.moved;
    held.mtime = files.tick();
    files.calledBy(rename.moved, rename.to);
    files.calledBy(replaced, rename.from);
}

function placed(way: Doorway, rename: Rename): void {
    const { files, numbers } = way;
    const { flags, folder, fromName, moved, replaced, to, toName } = rename;
    if (flags === numbers.RENAME_SWAP && replaced !== undefined && toName !== undefined) {
        took(way, 'swapped');
        swapped(way, rename, replaced, toName);
        return;
    }
    took(way, 'moved');
    if (replaced !== undefined && toName !== undefined) {
        replaceable(way, moved, replaced);
        took(way, 'replaced');
        files.drop(folder, toName);
        files.unnamed(replaced);
    }
    files.drop(folder, fromName);
    files.add(folder, toName ?? to, moved);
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
    files.unsticky(folder, 'a name renamed or replaced');
    const moved = files.entry(folder, from) ?? refuse('ENOENT');
    const held = files.inode(folder);
    const rename: Rename = {
        flags,
        folder,
        from,
        fromName: files.held(held, from) ?? from,
        moved,
        replaced: files.entry(folder, to),
        to,
        toName: files.held(held, to),
    };
    if (files.caseless) {
        renamedOnDarwin(way, rename);
        if (rename.toName === rename.fromName) {
            return;
        }
    }
    if (allowed(way, rename)) {
        placed(way, rename);
    }
}
