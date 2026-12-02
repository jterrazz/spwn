import type { Files } from '../fs/files.ts';
import type { Actor, Description } from '../fs/inodes.ts';
import { has } from '../fs/modes.ts';
import { refuse, unproven } from '../fs/refusal.ts';
import type { Numbers } from './numbers.ts';

// value: what an open asks: to read, to write, or both, by the two low bits every system keeps them in.
function access(flags: number): { readonly read: boolean; readonly write: boolean } {
    const mode = flags % 4;
    return { read: mode === 0 || mode === 2, write: mode === 1 || mode === 2 };
}

function describing(inode: number, flags: number, numbers: Numbers): Description {
    const asked = access(flags);
    return {
        append: has(flags, numbers.O_APPEND),
        inode,
        lock: '',
        offset: 0,
        readable: asked.read,
        writable: asked.write,
    };
}

interface Asking {
    readonly actor: Actor;
    readonly directory: boolean;
    readonly flags: number;
}

// invariant: an existing file is opened as the system opens it: a folder asked as one, never written, every kind
// read or written only with leave to.
function permitted(files: Files, inode: number, asking: Asking): void {
    const { actor, flags } = asking;
    const node = files.inode(inode);
    const asked = access(flags);
    if (asking.directory && node.kind !== 'folder') {
        refuse('ENOTDIR');
    }
    if (node.kind === 'folder' && asked.write) {
        refuse('EISDIR');
    }
    if (
        (asked.read && !files.may(inode, actor, 4)) ||
        (asked.write && !files.may(inode, actor, 2))
    ) {
        refuse('EACCES');
    }
}

// invariant: a pipe opened to write alone with no reader is refused at once, one opened to read and write is its own
// reader, and one opened without O_NONBLOCK waits, which no case has proven.
function piped(files: Files, numbers: Numbers, inode: number, flags: number): void {
    if (files.inode(inode).kind === 'socket') {
        throw new Error('nobody has proven what an open of a socket answers here: add a case');
    }
    if (files.inode(inode).kind !== 'fifo') {
        return;
    }
    if (!has(flags, numbers.O_NONBLOCK)) {
        unproven('an open of a pipe that waits for its other end');
    }
    const reader = Object.values(files.state.descriptions).some(
        (each) => each.inode === inode && each.readable,
    );
    const asked = access(flags);
    if (asked.write && !asked.read && !reader) {
        refuse('ENXIO');
    }
}

// value: a file made where no name was: where it is, who makes it, at which mode, and how it is opened.
export interface Making {
    readonly actor: Actor;
    readonly flags: number;
    readonly folder: number;
    readonly name: string;
    readonly perm: number;
}

// invariant: a process's descriptors: each number names a file opened, which copies share with their place and their
// lock; a file opened is let go, its lock with it, once no descriptor of any process names it, and a file no name
// holds is gone once no descriptor holds it either.
export class Descriptors {
    readonly #files: Files;
    readonly #held = new Map<number, number>();
    readonly #numbers: Numbers;

    constructor(files: Files, numbers: Numbers) {
        this.#files = files;
        this.#numbers = numbers;
    }

    description(fd: number): Description {
        const id = this.#held.get(fd);
        const found = id === undefined ? undefined : this.#files.state.descriptions[String(id)];
        return found ?? refuse('EBADF');
    }

    has(fd: number): boolean {
        return this.#held.has(fd);
    }

    // value: the folder a descriptor holds, ENOTDIR when it holds another kind of file.
    folder(fd: number): number {
        const { inode } = this.description(fd);
        return this.#files.inode(inode).kind === 'folder' ? inode : refuse('ENOTDIR');
    }

    give(description: Description): number {
        const id = this.#files.state.nextDescription;
        this.#files.state.nextDescription += 1;
        this.#files.state.descriptions[String(id)] = description;
        return this.number(id);
    }

    number(id: number): number {
        let fd = 3;
        while (this.#held.has(fd)) {
            fd += 1;
        }
        this.#held.set(fd, id);
        return fd;
    }

    dup(fd: number): number {
        this.description(fd);
        return this.number(this.#held.get(fd) ?? refuse('EBADF'));
    }

    close(fd: number): void {
        const id = this.#held.get(fd) ?? refuse('EBADF');
        this.#held.delete(fd);
        if ([...this.#held.values()].includes(id)) {
            return;
        }
        const { descriptions } = this.#files.state;
        const description = descriptions[String(id)];
        Reflect.deleteProperty(descriptions, String(id));
        if (description !== undefined) {
            this.#files.collected(description.inode);
        }
    }

    // invariant: a lock is held by a file opened, never by a process: a second file opened on the same file is refused
    // a lock the first holds as it would be in another process, and is told at once, the door never waiting. Darwin locks
    // no pipe (ENOTSUP), and its letting go of one no case has proven.
    flock(fd: number, operation: number): void {
        const numbers = this.#numbers;
        const known = [
            numbers.LOCK_UN,
            numbers.LOCK_SH + numbers.LOCK_NB,
            numbers.LOCK_EX + numbers.LOCK_NB,
        ];
        if (!known.includes(operation)) {
            refuse('EINVAL');
        }
        const description = this.description(fd);
        const darwinPipe =
            this.#files.state.system === 'darwin' &&
            this.#files.inode(description.inode).kind === 'fifo';
        if (darwinPipe && operation === numbers.LOCK_UN) {
            unproven('a pipe let go of a lock on Darwin');
        }
        if (darwinPipe) {
            refuse('ENOTSUP');
        }
        if (operation === numbers.LOCK_UN) {
            description.lock = '';
            return;
        }
        const wanted = has(operation, numbers.LOCK_EX) ? 'ex' : 'sh';
        const others = Object.values(this.#files.state.descriptions).filter(
            (each) => each !== description && each.inode === description.inode && each.lock !== '',
        );
        if (others.some((each) => wanted === 'ex' || each.lock === 'ex')) {
            if (description.lock !== wanted && this.#files.state.system === 'linux') {
                description.lock = '';
            }
            refuse('EWOULDBLOCK');
        }
        description.lock = wanted;
    }

    opened(inode: number, flags: number, actor: Actor): number {
        const directory = has(flags, this.#numbers.O_DIRECTORY);
        permitted(this.#files, inode, { actor, directory, flags });
        piped(this.#files, this.#numbers, inode, flags);
        return this.give(describing(inode, flags, this.#numbers));
    }

    // value: a file made where no name was, opened as it was asked whatever its mode says, as the one who made it.
    created(making: Making): number {
        const { actor, flags, folder, name, perm } = making;
        const made = this.#files.made('file', perm, this.owner(folder, actor), folder);
        this.#files.add(folder, name, made);
        return this.give(describing(made, flags, this.#numbers));
    }

    // value: who a file made in a folder belongs to: its maker, in the maker's group on Linux and the folder's on Darwin.
    owner(folder: number, actor: Actor): Actor {
        return this.#files.state.system === 'darwin'
            ? { ...actor, gid: this.#files.inode(folder).gid }
            : actor;
    }
}
