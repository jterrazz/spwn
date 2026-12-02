import { isRecord } from '@spwn/specs/systems/kernel';

import type { Kernel } from './ground.ts';
import { opens } from './steps.ts';
import type { Step } from './steps.ts';

// value: what a run of a sequence says: each verb's answer, made comparable across kernels, then the tree after it.
export type Told = { readonly answers: readonly string[]; readonly tree: readonly string[] };

// value: a descriptor number no process of a run holds, which every kernel refuses as no descriptor (EBADF).
export const unopened = 999_999;

// value: how a kernel's answers are made comparable: descriptors by the order they were opened in, files by the order
// they were first seen, the user by `me`, and what a system says of the device and the time it never says alike.
export class Said {
    readonly #closed = new Set<number>();
    readonly #files = new Map<bigint, number>();
    readonly #handles: number[] = [];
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
    }

    opened(fd: number): string {
        this.#handles.push(fd);
        return `fd#${String(this.#handles.length)}`;
    }

    // invariant: a folder's length is the file system's, not the kernel's (ext4, tmpfs and APFS each say their own),
    // so it is said of a file and a link alone.
    stat(value: Readonly<Record<string, unknown>>): string {
        const ino = typeof value.ino === 'bigint' ? value.ino : -1n;
        if (!this.#files.has(ino)) {
            this.#files.set(ino, this.#files.size + 1);
        }
        const file = `#${String(this.#files.get(ino))}`;
        const uid = value.uid === this.#uid ? 'me' : String(value.uid);
        const size = value.kind === 'folder' ? '' : ` size ${String(value.size)}`;
        const mode = typeof value.mode === 'number' ? value.mode.toString(8) : '?';
        return `${String(value.kind)} ${file} mode ${mode} nlink ${String(value.nlink)} uid ${uid}${size}`;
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
        return said.stat(value);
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
