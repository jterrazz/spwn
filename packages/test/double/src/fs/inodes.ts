import type { KernelName } from '../kernel/numbers.ts';

// value: the kind of a file the machine holds.
export type FileKind = 'fifo' | 'file' | 'folder' | 'link' | 'socket';

// value: one file of the machine, whatever names lead to it: its kind, its twelve bits of mode, its owner and group,
// how many names it has, what it holds (its bytes, its names, or the text a link names), the folder above a folder, when
// it was made and last changed on the machine's clock, whether a folder was taken away while a descriptor still held it, and the
// name the kernel last gave it, which Darwin resolves a path to.
export interface Inode {
    born: number;
    bytes: number[];
    called: string;
    entries: Record<string, number>;
    gid: number;
    kind: FileKind;
    mtime: number;
    nlink: number;
    parent: number;
    perm: number;
    removed: boolean;
    target: string;
    uid: number;
}

// value: a file opened: the file, where the next read starts, what it was opened for, and the lock it holds, if any.
export interface Description {
    append: boolean;
    inode: number;
    lock: '' | 'ex' | 'sh';
    offset: number;
    readable: boolean;
    writable: boolean;
}

// value: the `fs` state as JSON alone: the system whose rules it keeps, its files by number, the folder at `/`, the
// files opened by number, and the machine's clock, in milliseconds since the epoch.
export interface FsState {
    clock: number;
    descriptions: Record<string, Description>;
    inodes: Record<string, Inode>;
    next: number;
    nextDescription: number;
    root: number;
    system: KernelName;
}

// value: who asks: a user, its groups and the mask its files are made under.
export interface Actor {
    readonly gid: number;
    readonly groups: readonly number[];
    readonly uid: number;
    readonly umask: number;
}

// value: what a case or a seed lays at a name: a file and its text, a folder and what it holds, a link and the text it
// names, or a pipe; with its mode when it says one.
export type Laid =
    | { readonly fifo: true; readonly mode?: number }
    | { readonly file: string; readonly mode?: number }
    | { readonly folder: Readonly<Record<string, Laid>>; readonly mode?: number }
    | { readonly link: string };

// value: what a name resolves to: the file, and the folder it was found in under the name it is held by there.
export interface Found {
    readonly folder: number;
    readonly inode: number;
    readonly name: string;
}
