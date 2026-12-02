import { isRecord } from '@spwn/specs/systems/kernel';

import type { Kernel } from './ground.ts';
import { opens } from './steps.ts';
import type { Step } from './steps.ts';

// value: what a run of a sequence says: the steps it played, each verb's answer, made comparable across kernels, then
// the tree after it.
export type Told = {
    readonly answers: readonly string[];
    readonly steps: readonly Step[];
    readonly tree: readonly string[];
};

// value: a descriptor number no process of a run holds, which every kernel refuses as no descriptor (EBADF).
export const unopened = 999_999;

// value: how a kernel's answers are made comparable: descriptors by the order they were opened in, files by the order
// they were first seen, the user by `me`, a file's time of change by whether it moved since that file was last stated,
// and what a system says of the device and of the time itself never, as no two kernels say them alike.
export class Said {
    readonly #closed = new Set<number>();
    readonly #files = new Map<bigint, number>();
    readonly #handles: number[] = [];
    readonly #times = new Map<number, unknown>();
    readonly #uid: number;

    constructor(uid: number) {
        this.#uid = uid;
    }

    // invariant: a handle closed names no descriptor any more, whatever number the kernel gives the next file it opens,
    // so a run never reaches by an old handle a file the two kernels numbered differently.
    handleOf(at: number, held: number): number {
        if (this.#closed.has(at)) {
            return unopened;
        }
        return at === 0 ? held : (this.#handles[at - 1] ?? unopened);
    }

    closed(at: number): void {
        this.#closed.add(at);
    }

    // invariant: files are told apart afresh after a step that may free one, as its number may be given again.
    forget(): void {
        this.#files.clear();
        this.#times.clear();
    }

    // value: whether a file's time of change is held, so that the next stat of that file may say it moved.
    remembers(): boolean {
        return this.#times.size > 0;
    }

    // invariant: a file's time is said only against its own last stat within one stretch: `mtime new` when it moved,
    // `mtime same` when not; a folder's is the file system's to move, and is never said; a stat of the door (`fstatat`)
    // carries no time in the contract, so it says none and leaves the last one held.
    #moved(file: number, value: Readonly<Record<string, unknown>>, timed: boolean): string {
        if (!timed || value.kind !== 'file') {
            return '';
        }
        const before = this.#times.get(file);
        const known = this.#times.has(file);
        this.#times.set(file, value.mtime);
        if (!known) {
            return '';
        }
        return before === value.mtime ? ' mtime same' : ' mtime new';
    }

    opened(fd: number): string {
        this.#handles.push(fd);
        return `fd#${String(this.#handles.length)}`;
    }

    // invariant: a folder's length is the file system's, not the kernel's (ext4, tmpfs and APFS each say their own),
    // so it is said of a file and a link alone.
    stat(value: Readonly<Record<string, unknown>>, timed = true): string {
        const ino = typeof value.ino === 'bigint' ? value.ino : -1n;
        if (!this.#files.has(ino)) {
            this.#files.set(ino, this.#files.size + 1);
        }
        const label = this.#files.get(ino) ?? 0;
        const uid = value.uid === this.#uid ? 'me' : String(value.uid);
        const size = value.kind === 'folder' ? '' : ` size ${String(value.size)}`;
        const mode = typeof value.mode === 'number' ? value.mode.toString(8) : '?';
        return `${String(value.kind)} #${String(label)} mode ${mode} nlink ${String(value.nlink)} uid ${uid}${size}${this.#moved(label, value, timed)}`;
    }
}

function valued(said: Said, step: Step, value: unknown): string {
    if (value === undefined || value === null) {
        return 'done';
    }
    if (opens(step)) {
        return typeof value === 'number' ? said.opened(value) : 'no descriptor';
    }
    if (Array.isArray(value)) {
        return `[${value.map(String).toSorted().join(', ')}]`;
    }
    if (value instanceof Uint8Array) {
        return `bytes ${JSON.stringify(Buffer.from(value).toString('utf8'))}`;
    }
    if (isRecord(value)) {
        return said.stat(value, step.verb !== 'fstatat');
    }
    return typeof value === 'string' ? value : JSON.stringify(value);
}

// value: an answer said the same way whichever kernel gave it.
export function told(kernel: Kernel, said: Said, step: Step, answer: unknown): string {
    if (!isRecord(answer)) {
        return String(answer);
    }
    if (typeof answer.errno === 'number') {
        return `errno ${kernel.named(answer.errno)}`;
    }
    return valued(said, step, answer.value);
}
