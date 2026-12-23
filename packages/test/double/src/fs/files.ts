import type { KernelName } from '../kernel/numbers.ts';
import type { Actor, FileKind, Found, FsState, Inode, Laid } from './inodes.ts';
import { treeLaid } from './lay.ts';
import { has } from './modes.ts';
import { nameKnown, pathKnown } from './names.ts';
import { refuse, refused } from './refusal.ts';
import { walked } from './walk.ts';

const epoch = 1_764_633_600_000;

const rootActor: Actor = { gid: 0, groups: [0], uid: 0, umask: 0 };

// invariant: the machine's files as the kernel of its system keeps them: a name is looked up in a folder, case-blind on
// Darwin while its case is kept, and a path walks folder by folder, each searched with leave to enter it, following a
// link on its way and, when asked, at its end, at most as many links as the system follows.
export class Files {
    #account: number | undefined;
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
        const root = files.made('folder', 0o755, rootActor);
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
        const now = this.tick();
        this.state.inodes[String(number)] = {
            born: now,
            bytes: [],
            called: '',
            entries: {},
            gid: actor.gid,
            kind,
            mtime: now,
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
        nameKnown(name, this.caseless);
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
    // name in it on Darwin; none once it was taken away on Linux, which Darwin does not say.
    links(number: number): number {
        const inode = this.inode(number);
        if (inode.kind !== 'folder') {
            return inode.nlink;
        }
        if (inode.removed && !this.caseless) {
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
                [0o100, 0o10, 0o1].some((each) => has(perm, each))
            );
        }
        const shift = inode.uid === actor.uid ? 6 : actor.groups.includes(inode.gid) ? 3 : 0;
        return Math.floor(perm / 2 ** shift / bit) % 2 === 1;
    }

    walk(start: number, path: string, follow: boolean, actor: Actor): Found {
        return walked(this, start, path, { actor, follow });
    }

    // value: the folder a name of a path is in and that name, the folder walked to with every link followed.
    parentOf(start: number, path: string, actor: Actor): { folder: number; name: string } {
        pathKnown(path);
        const at = path.lastIndexOf('/');
        const name = at === -1 ? path : path.slice(at + 1);
        const above = at === -1 ? '.' : path.slice(0, at) === '' ? '/' : path.slice(0, at);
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

    // invariant: a sticky folder lets only some take or follow its names, by rules no kernel case shows yet (Linux
    // refuses with EPERM, Darwin with EACCES, and Linux follows no other's link there): a name of one is never taken
    // away, renamed, replaced or followed as a link.
    unsticky(folder: number, what: string): void {
        if (has(this.inode(folder).perm, 0o1000)) {
            refused(`${what} in a sticky folder`);
        }
    }

    // invariant: the machine's files are one account's, laid for it and walked by its processes alone: root, or any
    // other account, as an owner or a process would meet another's files, by rules no kernel case shows yet.
    owned(uid: number): void {
        if (uid === 0 || (this.#account !== undefined && uid !== this.#account)) {
            refused(`the account ${String(uid)} beside the machine's one account`);
        }
        this.#account = uid;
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
                    last ? owner : rootActor,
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

    lay(folder: number, tree: Readonly<Record<string, Laid>>, owner: Actor): void {
        treeLaid(this, folder, tree, owner);
    }
}
