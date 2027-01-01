import { refused } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

import { unreadable, Worded } from './modes.ts';

export const inherited = new Mode({
    code: 'library.inherited',
    repair: 'change the file the cause names, or run it again with `--own`, which first copies here all it inherits',
    type: refused,
    when: "a list, or a size, written in a file replaces its parent's whole, and this file has none of its own",
});

export const throughPack = new Mode({
    code: 'library.through-pack',
    repair: 'drop the plugin from the pack the cause names, or drop the pack from this file',
    type: refused,
    when: 'the plugin comes from a pack, so the file has no line of it to drop',
});

export const unreachablePiece = new Mode({
    code: 'library.unreachable-piece',
    repair: 'copy the piece into the folder with `spwn library copy <name> @<folder>/<name>`, then name the copy',
    type: refused,
    when: 'a file of a shared folder cannot name a file of yours, which the others do not have',
});

export const byHand = new Mode({
    code: 'library.by-hand',
    repair: 'open the file the cause names and change that line yourself',
    type: refused,
    when: 'the file is written in a way Spwn cannot change without touching something else, so it was left as it is',
});

export const meanwhile = new Mode({
    code: 'library.meanwhile',
    repair: 'read the file again, then run the change again',
    type: refused,
    when: 'the file was changed by someone else meanwhile, and their text was kept',
});

export const valueRefused = new Mode({
    code: 'library.value-refused',
    repair: 'read the cause, and ask for a change the file can take',
    type: refused,
    when: 'the file would no longer be valid, or no longer have a plan, so nothing was written',
});

export const parentUnread = new Worded(inherited, {
    repair: 'repair the parent the cause names, then run the change again',
    when: 'what this file takes from its parents cannot be read, and a list or a size written here would replace it unseen',
});

export const packUnread = new Worded(throughPack, {
    repair: 'repair the pack the cause names, or drop that pack, then run the change again',
    when: 'a pack of the file cannot be read, so it cannot be known whether the plugin comes from it, and nothing was written',
});

export const rightsUnknown = new Worded(valueRefused, {
    repair: 'repair the file the cause names, or give another parent, then run the change again',
    when: 'a file it would build on cannot be read, so what the machine may ask of Spwn, and its protection, cannot be known, and nothing was written',
});

export const faultFirst = new Worded(valueRefused, {
    repair: 'repair the fault the cause names, then run the change again',
    when: 'the file already holds a fault, which hides what the change would break, so nothing was written',
});

export const rightsMoved = new Worded(valueRefused, {
    repair: 'give the two files the cause names the same `spwn` and `protected`, or change the parent in the file yourself',
    when: 'the change of parent would change what the machine may ask of Spwn, or its protection, so nothing was written',
});

export const notHeld = new Worded(valueRefused, {
    repair: 'read what the file holds with `spwn machinefile show <name>`, then drop one of those names',
    when: 'the file holds no such piece to drop, so nothing was written',
});

export const notInPack = new Worded(valueRefused, {
    repair: 'read what the pack holds with `spwn library show <name>`, then drop one of those names',
    when: 'the pack holds no such plugin to drop, so nothing was written',
});

export const parentFirst = new Worded(valueRefused, {
    repair: 'edit the file by hand',
    when: 'a change of parent changes what the file inherits, so it is made alone and nothing was written',
});

export const diskFull = new Worded(unreadable, {
    repair: 'free some space on that disk, then run the change again',
    when: 'the disk is full, so the new text was not written and the file is as it was',
});

export const diskRigid = new Worded(unreadable, {
    repair: 'change the file yourself, or move its folder to a disk in the APFS format',
    when: 'the disk cannot put a new text in place in one step, so nothing was written and the file is as it was',
});

export const fileLocked = new Worded(unreadable, {
    repair: 'unlock the file the cause names (Get Info in Finder, `chflags nouchg <path>`, `chmod u+w <path>` or `chmod -N <path>`), then run the change again',
    when: 'the file is locked, read only or protected by its access list, so nothing was written and it is as it was',
});

export const notKept = new Worded(unreadable, {
    repair: 'read the cause, take away what it names if you do not need it, or change the file yourself',
    when: 'the new file could not carry all the old one does, so nothing was written and the file is as it was',
});

export const notUndone = new Worded(unreadable, {
    repair: 'read the file and the hidden one the cause names, and keep at the name the text you want',
    when: 'the change was cut short and could not be undone, so the file may hold another text than you expect',
});

// value: every way a change to a file is refused for what that file, its parents or its disk are, by its name: several
// share a code, and only their sentence tells one from another.
export const unwritten = {
    byHand,
    diskFull,
    diskRigid,
    faultFirst,
    fileLocked,
    inherited,
    meanwhile,
    notHeld,
    notInPack,
    notKept,
    notUndone,
    packUnread,
    parentFirst,
    parentUnread,
    rightsMoved,
    rightsUnknown,
    throughPack,
    unreachablePiece,
    valueRefused,
} as const;
