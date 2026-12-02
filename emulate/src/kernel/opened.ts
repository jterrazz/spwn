import { Refusal } from '../fs/files.ts';
import type { Actor, Description, Files } from '../fs/files.ts';
import type { Numbers } from './numbers.ts';

function refuse(errno: string): never {
    throw new Refusal(errno);
}

// value: whether a flag, one bit, is among the flags given.
export function has(flags: number, flag: number): boolean {
    return flag !== 0 && Math.floor(flags / flag) % 2 === 1;
}

// value: what an open asks: to read, to write, or both, by the two low bits every system keeps them in.
function access(flags: number): { readonly read: boolean; readonly write: boolean } {
    const mode = flags % 4;
    return { read: mode === 0 || mode === 2, write: mode === 1 || mode === 2 };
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

    closeAll(): void {
        for (const fd of [...this.#held.keys()]) {
            this.close(fd);
        }
    }

    // invariant: a lock is held by a file opened, never by a process: a second file opened on the same file is refused
    // a lock the first holds as it would be in another process, and is told at once, the door never waiting.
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

    // invariant: an existing file is opened as the system opens it: a folder asked as one, never written, every kind
    // read or written only with leave to, and a pipe opened to write with no reader refused at once.
    opened(inode: number, flags: number, actor: Actor): number {
        const numbers = this.#numbers;
        const node = this.#files.inode(inode);
        const asked = access(flags);
        if (has(flags, numbers.O_DIRECTORY) && node.kind !== 'folder') {
            refuse('ENOTDIR');
        }
        if (node.kind === 'folder' && asked.write) {
            refuse('EISDIR');
        }
        if (
            (asked.read && !this.#files.may(inode, actor, 4)) ||
            (asked.write && !this.#files.may(inode, actor, 2))
        ) {
            refuse('EACCES');
        }
        if (node.kind === 'fifo' && !has(flags, numbers.O_NONBLOCK)) {
            throw new Error(
                'nobody has proven what an open of a pipe that waits answers here: add a case',
            );
        }
        if (node.kind === 'fifo' && asked.write) {
            const reader = Object.values(this.#files.state.descriptions).some(
                (each) => each.inode === inode && each.readable,
            );
            if (!reader) {
                refuse('ENXIO');
            }
        }
        return this.give({
            append: has(flags, numbers.O_APPEND),
            inode,
            lock: '',
            offset: 0,
            readable: asked.read,
            writable: asked.write,
        });
    }

    // value: a file made where no name was, opened as it was asked whatever its mode says, as the one who made it.
    created(folder: number, name: string, perm: number, flags: number, actor: Actor): number {
        const made = this.#files.made('file', perm, this.owner(folder, actor), folder);
        this.#files.add(folder, name, made);
        const asked = access(flags);
        return this.give({
            append: has(flags, this.#numbers.O_APPEND),
            inode: made,
            lock: '',
            offset: 0,
            readable: asked.read,
            writable: asked.write,
        });
    }

    // value: who a file made in a folder belongs to: its maker, in the maker's group on Linux and the folder's on Darwin.
    owner(folder: number, actor: Actor): Actor {
        return this.#files.state.system === 'darwin'
            ? { ...actor, gid: this.#files.inode(folder).gid }
            : actor;
    }
}
