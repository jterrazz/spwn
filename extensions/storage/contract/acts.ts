import { Mode, refused } from '@spwn/core/extension';

// value: the folder of the home every program of its user may keep a cache in, the word the owner types on This Mac.
export const cacheFolder = '.cache';

// value: the word typed at the place of a folder for the images fetched for machines that nothing uses any more.
export const fetchedImages = 'images';

// value: what a plugin keeps in a home that an erase takes back to nothing: its folders, by their path from the home.
export type Kept = {
    readonly plugin: string;
    readonly folders: readonly string[];
};

// invariant: an erase takes only the folders of this table, which names none of the roots the system gives a program:
// rules K-05 and M-05 refuse a file of this tree that names one, so nothing typed reaches them.
export const keeps: readonly Kept[] = [
    { folders: ['.bun/install/cache'], plugin: 'bun' },
    { folders: ['.npm'], plugin: 'npm' },
    { folders: ['Library/Developer/Xcode/DerivedData'], plugin: 'xcode' },
];

// invariant: a free empties only the folders of this table, by their path from the home, each one named and none
// matched by a pattern: what its tools fetch or build again at their next run. It holds every cache the page lists,
// so a free removes what the page says it frees (plan amendment 158 (S3)), and the home's `.cache` last.
export const rebuilt: readonly string[] = [
    'Library/Developer/Xcode/DerivedData',
    '.npm/_cacache',
    cacheFolder,
];

// value: the folders a free empties, by the folder typed: that one alone, or every one of the table when none is.
export function emptied(folder: string): readonly string[] {
    return folder === '' ? rebuilt : [folder];
}

// value: a folder a plugin's tool kept in the home before it was told to keep it elsewhere, and where the tool reads
// where it keeps it now: the file of its settings in the home, and the key that names the place.
export type Left = {
    readonly plugin: string;
    readonly folder: string;
    readonly settings: string;
    readonly key: string;
};

// invariant: a move takes only the folder of this table, and moves it to where the tool's settings say it keeps it
// now, read from its file with no program run, so asking leaves the home as it was: the place is the settings' own
// value, read below the home, so no file of this tree names a place of the roots the system gives a program (rules
// K-05 and M-05), and a tool whose settings name no place keeps it where it is and has nothing to move.
export const leaves: readonly Left[] = [
    { folder: '.npm', key: 'cache', plugin: 'npm', settings: '.npmrc' },
];

// value: a folder of the table a disk holds under another spelling: it answers to the name, and it is not that name, so
// it may be the owner's own.
export const spelled = new Mode({
    code: 'storage.other-spelling',
    repair: 'look at the folder found. If it is the one to erase, rename it to the name expected or delete it yourself, then run it again',
    type: refused,
    when: 'this disk ignores letter case, and the folder found there is not spelled as the one this erase takes, so it may be your own and nothing was erased',
});

// value: what a plugin's erase takes, as a person reads it before typing its name again.
export function listed(plugin: string): string {
    const kept = keeps.find((one) => one.plugin === plugin);
    return kept === undefined ? 'nothing it is known to keep' : kept.folders.join(', ');
}

// value: what a plugin's move takes, as a person reads it before typing its name again.
export function moving(plugin: string): string {
    const left = leaves.find((one) => one.plugin === plugin);
    return left === undefined
        ? 'nothing it is known to leave'
        : `${left.folder}, to where ${plugin} says it keeps it now`;
}
