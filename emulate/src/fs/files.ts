import type { KernelName } from '../kernel/numbers.ts';

// value: the kind of a file the machine holds.
export type FileKind = 'fifo' | 'file' | 'folder' | 'link';

// value: one file of the machine, whatever names lead to it: its kind, its twelve bits of mode, its owner and group,
// how many names it has, what it holds (its bytes, its names, or the text a link names), the folder above a folder, when
// it last changed on the machine's clock, whether a folder was taken away while a descriptor still held it, and the
// name the kernel last gave it, which Darwin resolves a path to.
export interface Inode {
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

// value: the `fs` slice as JSON alone: the system whose rules it keeps, its files by number, the folder at `/`, the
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

// invariant: a refusal of the file system is the name of the system's error, thrown by the verb and answered by the
// kernel as that system numbers it.
export class Refusal extends Error {
    constructor(readonly errno: string) {
        super(errno);
    }
}

function refuse(errno: string): never {
    throw new Refusal(errno);
}

// value: what a name resolves to: the file, and the folder it was found in under the name it is held by there.
export interface Found {
    readonly folder: number;
    readonly inode: number;
    readonly name: string;
}

const epoch = 1_764_633_600_000;

// invariant: the machine's files as the kernel of its system keeps them: a name is looked up in a folder, case-blind on
// Darwin while its case is kept, and a path walks folder by folder, each searched with leave to enter it, following a
// link on its way and, when asked, at its end, at most as many links as the system follows.
export class Files {
    readonly state: FsState;

    constructor(state: FsState) {
        this.state = state;
    }

    static fresh(system: KernelName): Files {
        const files = new Files({
            clock: epoch,
            descriptions: {},
            inodes: {},
            next: 2,
            nextDescription: 1,
            root: 2,
            system,
        });
        const root = files.made('folder', 0o755, { gid: 0, groups: [0], uid: 0, umask: 0 });
        files.inode(root).parent = root;
        return files;
    }

    get caseless(): boolean {
        return this.state.system === 'darwin';
    }

    inode(number: number): Inode {
        return this.state.inodes[String(number)] ?? refuse('EBADF');
    }

    tick(): number {
        this.state.clock += 1;
        return this.state.clock;
    }

    made(kind: FileKind, perm: number, actor: Actor, parent = 0): number {
        const number = this.state.next;
        this.state.next += 1;
        this.state.inodes[String(number)] = {
            bytes: [],
            called: '',
            entries: {},
            gid: actor.gid,
            kind,
            mtime: this.tick(),
            nlink: kind === 'folder' ? 0 : 1,
            parent,
            perm,
            removed: false,
            target: '',
            uid: actor.uid,
        };
        return number;
    }

    // value: the name a folder holds that a name given leads to, case-blind on Darwin; nothing when it holds none.
    held(folder: Inode, name: string): string | undefined {
        if (name in folder.entries) {
            return name;
        }
        if (!this.caseless) {
            return undefined;
        }
        const lower = name.toLowerCase();
        return Object.keys(folder.entries).find((each) => each.toLowerCase() === lower);
    }

    // value: how many names a file has: a folder's own, its name and its `.`, plus each folder in it on Linux and each
    // name in it on Darwin; none once it was taken away.
    links(number: number): number {
        const inode = this.inode(number);
        if (inode.kind !== 'folder') {
            return inode.nlink;
        }
        if (inode.removed) {
            return 0;
        }
        const inside = Object.values(inode.entries);
        return (
            2 +
            (this.caseless
                ? inside.length
                : inside.filter((each) => this.inode(each).kind === 'folder').length)
        );
    }

    may(number: number, actor: Actor, bit: number): boolean {
        const inode = this.inode(number);
        const perm = inode.perm % 0o1000;
        if (actor.uid === 0) {
            return (
                bit !== 1 ||
                inode.kind === 'folder' ||
                [0o100, 0o10, 0o1].some((each) => Math.floor(perm / each) % 2 === 1)
            );
        }
        const shift = inode.uid === actor.uid ? 6 : actor.groups.includes(inode.gid) ? 3 : 0;
        return Math.floor(perm / 2 ** shift / bit) % 2 === 1;
    }

    // invariant: a path walks from a folder, or from `/` when it starts there: an empty step or `.` stays, `..` climbs,
    // every folder walked through is searched with leave to enter it, and a link is followed on the way, at the end
    // when asked or when a separator follows it, and refused with ELOOP past the system's count.
    walk(start: number, path: string, follow: boolean, actor: Actor): Found {
        const most = this.caseless ? 32 : 40;
        const steps = path.split('/');
        let folder = path.startsWith('/') ? this.state.root : start;
        let followed = 0;
        let found: Found = { folder, inode: folder, name: '.' };
        if (path.startsWith('/')) {
            steps.shift();
        }
        while (steps.length > 0) {
            const step = steps.shift() ?? '';
            const last = steps.length === 0;
            const at = this.inode(found.inode);
            if (at.kind !== 'folder') {
                refuse('ENOTDIR');
            }
            if (step === '') {
                continue;
            }
            if (!this.may(found.inode, actor, 1)) {
                refuse('EACCES');
            }
            if (step === '.') {
                continue;
            }
            folder = found.inode;
            if (step === '..') {
                found = { folder: at.parent, inode: at.parent, name: '..' };
                continue;
            }
            const name = this.held(at, step) ?? refuse('ENOENT');
            const inode = at.entries[name] ?? refuse('ENOENT');
            const child = this.looked(inode, name);
            if (child.kind === 'link' && (!last || follow)) {
                followed += 1;
                if (followed > most) {
                    refuse('ELOOP');
                }
                const target = child.target.split('/');
                if (child.target.startsWith('/')) {
                    target.shift();
                    found = { folder: this.state.root, inode: this.state.root, name: '/' };
                } else {
                    found = { folder, inode: folder, name: '.' };
                }
                steps.unshift(...target);
                continue;
            }
            found = { folder, inode, name };
        }
        return found;
    }

    // value: the folder a name of a path is in and that name, the folder walked to with every link followed.
    parentOf(start: number, path: string, actor: Actor): { folder: number; name: string } {
        const cut = path.replace(/\/+$/u, '');
        const at = cut.lastIndexOf('/');
        const name = at === -1 ? cut : cut.slice(at + 1);
        const above = at === -1 ? '.' : cut.slice(0, at) === '' ? '/' : cut.slice(0, at);
        const folder = this.walk(start, above, true, actor).inode;
        if (this.inode(folder).kind !== 'folder') {
            refuse('ENOTDIR');
        }
        if (!this.may(folder, actor, 1)) {
            refuse('EACCES');
        }
        return { folder, name };
    }

    // invariant: `.` and `..` are entries of every folder, the folder itself and the one above it, never names a folder
    // holds among its own.
    entry(folder: number, name: string): number | undefined {
        const at = this.inode(folder);
        if (name === '.' || name === '') {
            return folder;
        }
        if (name === '..') {
            return at.parent;
        }
        const held = this.held(at, name);
        const inode = held === undefined ? undefined : at.entries[held];
        if (held !== undefined && inode !== undefined) {
            this.looked(inode, held);
        }
        return inode;
    }

    // invariant: a file found by a name is called by it from then on, unless that name is the one it is called by in
    // another case: Darwin keeps the name it last gave a file, at its making or its rename, until another is looked up.
    looked(inode: number, name: string): Inode {
        const at = this.inode(inode);
        if (at.called.toLowerCase() !== name.toLowerCase()) {
            at.called = name;
        }
        return at;
    }

    // value: a file given a name by its making or its rename: the name Darwin calls it by, whatever case its folder kept.
    calledBy(inode: number, name: string): void {
        this.inode(inode).called = name;
    }

    // invariant: a name is added to a folder taken away by nobody, with leave to write and enter it.
    addable(folder: number, actor: Actor): void {
        const at = this.inode(folder);
        if (at.removed) {
            refuse('ENOENT');
        }
        if (!this.may(folder, actor, 2) || !this.may(folder, actor, 1)) {
            refuse('EACCES');
        }
    }

    add(folder: number, name: string, inode: number): void {
        const at = this.inode(folder);
        at.entries[name] = inode;
        at.mtime = this.tick();
        const child = this.inode(inode);
        if (child.kind === 'folder') {
            child.parent = folder;
        }
        if (child.called === '') {
            child.called = name;
        }
    }

    drop(folder: number, name: string): void {
        const at = this.inode(folder);
        const held = this.held(at, name) ?? name;
        Reflect.deleteProperty(at.entries, held);
        at.mtime = this.tick();
    }

    // value: a file let go of one name, gone once no name and no descriptor holds it.
    unnamed(inode: number): void {
        const at = this.inode(inode);
        if (at.kind === 'folder') {
            at.removed = true;
            return;
        }
        at.nlink -= 1;
        this.collected(inode);
    }

    collected(inode: number): void {
        const at = this.state.inodes[String(inode)];
        if (
            at === undefined ||
            (at.kind !== 'folder' && at.nlink > 0) ||
            (at.kind === 'folder' && !at.removed)
        ) {
            return;
        }
        const open = Object.values(this.state.descriptions).some((each) => each.inode === inode);
        if (!open) {
            Reflect.deleteProperty(this.state.inodes, String(inode));
        }
    }

    // value: a folder laid at a path from the root, every folder on the way made for root at 0755 where none is, the
    // last one the owner's at its mode.
    folderAt(path: string, owner: Actor, perm: number): number {
        let at = this.state.root;
        const steps = path.split('/').filter((each) => each !== '');
        for (const [index, step] of steps.entries()) {
            const last = index === steps.length - 1;
            const found = this.entry(at, step);
            if (found === undefined) {
                const made = this.made(
                    'folder',
                    last ? perm : step === 'tmp' ? 0o1777 : 0o755,
                    last ? owner : { gid: 0, groups: [0], uid: 0, umask: 0 },
                    at,
                );
                this.add(at, step, made);
                at = made;
            } else {
                at = found;
            }
        }
        return at;
    }

    // value: a tree laid under a folder, one name at a time, every file made the owner's, at its mode or the default of
    // the owner's mask.
    lay(folder: number, tree: Readonly<Record<string, Laid>>, owner: Actor): void {
        for (const [name, laid] of Object.entries(tree)) {
            if (name.includes('/') || name === '' || name === '.' || name === '..') {
                refuse('EINVAL');
            }
            if ('link' in laid) {
                const perm = this.caseless ? 0o777 - (0o777 & owner.umask) : 0o777;
                const made = this.made('link', perm, owner, folder);
                this.inode(made).target = laid.link;
                this.add(folder, name, made);
                continue;
            }
            const kind: FileKind = 'folder' in laid ? 'folder' : 'fifo' in laid ? 'fifo' : 'file';
            const base = kind === 'folder' ? 0o777 : 0o666;
            const perm = laid.mode ?? base - (base & owner.umask);
            const made = this.made(kind, perm, owner, folder);
            this.add(folder, name, made);
            if ('file' in laid) {
                this.inode(made).bytes = [...new TextEncoder().encode(laid.file)];
            }
            if ('folder' in laid) {
                this.lay(made, laid.folder, owner);
            }
        }
    }
}
