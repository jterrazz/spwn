import { refusedName } from '@spwn/specs/systems/kernel';

import type { Door, Kernel } from './ground.ts';

// value: one verb a sequence calls: its name and its arguments, each a name under the run's folder, a handle (the folder
// held, 0, or the n-th descriptor the sequence opened), a mode, a set of flags by their names, or a count.
export type Step =
    | {
          readonly verb: 'boot.chmod' | 'boot.mkdir' | 'boot.openExclusive';
          readonly mode: number;
          readonly path: string;
      }
    | { readonly verb: 'close' | 'dup' | 'fstat' | 'fsync' | 'readdir'; readonly fd: number }
    | { readonly verb: 'fchmod'; readonly fd: number; readonly mode: number }
    | {
          readonly verb: 'fchmodat' | 'mkdirat';
          readonly dir: number;
          readonly mode: number;
          readonly name: string;
      }
    | { readonly verb: 'flock'; readonly fd: number; readonly flags: readonly string[] }
    | {
          readonly verb: 'fstatat' | 'unlinkat';
          readonly dir: number;
          readonly flags: readonly string[];
          readonly name: string;
      }
    | { readonly verb: 'linkat'; readonly dir: number; readonly from: string; readonly to: string }
    | {
          readonly verb: 'openat';
          readonly dir: number;
          readonly flags: readonly string[];
          readonly mode: number;
          readonly name: string;
      }
    | { readonly verb: 'read'; readonly count: number; readonly fd: number }
    | { readonly verb: 'readlinkat'; readonly dir: number; readonly name: string }
    | {
          readonly verb: 'renameat';
          readonly dir: number;
          readonly flags: readonly string[];
          readonly from: string;
          readonly to: string;
      }
    | {
          readonly verb: 'symlinkat';
          readonly dir: number;
          readonly name: string;
          readonly target: string;
      }
    | { readonly verb: 'write'; readonly at: number; readonly fd: number; readonly text: string }
    | {
          readonly verb:
              | 'boot.lstat'
              | 'boot.openFile'
              | 'boot.openFolder'
              | 'boot.readdir'
              | 'boot.realpath'
              | 'boot.rm'
              | 'boot.stat';
          readonly path: string;
      };

// invariant: the fuzz draws from a domain fixed before any run: names of one step, some case-twins and one that holds
// a separator; paths of up to three of them; link texts among the same, relative, so nothing is ever named from the
// root or climbs out of the run's folder; modes of the nine bits and one past the twelve; flags every system names; an
// open always asks not to wait, as a pipe opened otherwise would wait forever on the real kernel, and never asks to
// make a folder, which no verb of the door does.
const names = ['a', 'b', 'c', 'A', 'x', 'a/b'];
const pathSteps = ['a', 'b', 'c', 'A', 'x', '.'];
const targets = ['a', 'b', 'c', 'x', 'a/b', 'missing', '.'];
const modes = [0, 0o100, 0o200, 0o300, 0o400, 0o500, 0o600, 0o644, 0o700, 0o755, 0o777, 0o1_0000];
const accesses = [['O_RDONLY'], ['O_WRONLY'], ['O_RDWR']];
const extras = [
    [],
    ['O_NOFOLLOW'],
    ['O_DIRECTORY'],
    ['O_DIRECTORY', 'O_NOFOLLOW'],
    ['O_APPEND'],
    ['O_CREAT', 'O_NOFOLLOW'],
    ['O_CREAT', 'O_EXCL', 'O_NOFOLLOW'],
    ['O_CREAT'],
];
const locks = [['LOCK_EX', 'LOCK_NB'], ['LOCK_SH', 'LOCK_NB'], ['LOCK_UN'], ['LOCK_EX']];
const texts = ['', 'x', 'hello'];

// value: a seeded draw, the same numbers for the same seed on every host.
function prng(seed: number): () => number {
    let state = seed >>> 0 || 1;
    return () => {
        state = (state + 0x6d_2b_79_f5) >>> 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
    };
}

type Draw = <T>(among: readonly T[]) => T;

function pathOf(draw: Draw, random: () => number): string {
    const length = 1 + Math.floor(random() * 3);
    return Array.from({ length }, () => draw(pathSteps)).join('/');
}

// value: a handle the sequence names: 0, the folder held, or one of the descriptors it may have opened by now.
function handle(random: () => number, opened: number): number {
    return Math.floor(random() * (opened + 1));
}

// invariant: a name a sequence would hand a kernel from the root, or one that climbs, is refused as it is drawn: the
// draw fails, and nothing reaches any kernel with it.
function checked<S extends Step>(step: S): S {
    for (const [key, value] of Object.entries(step)) {
        if (typeof value === 'string' && key !== 'verb' && key !== 'text') {
            const refused = refusedName(value);
            if (refused !== undefined) {
                throw new Error(`a drawn step names ${refused}`);
            }
        }
    }
    return step;
}

function drawn(draw: Draw, random: () => number, opened: number): Step {
    const dir = handle(random, opened);
    const fd = handle(random, opened);
    const name = draw(names);
    const verbs: readonly (() => Step)[] = [
        () => ({
            dir,
            flags: ['O_NONBLOCK', ...draw(accesses), ...draw(extras)],
            mode: draw(modes),
            name,
            verb: 'openat',
        }),
        () => ({
            dir,
            flags: ['O_NONBLOCK', ...draw(accesses), ...draw(extras)],
            mode: draw(modes),
            name,
            verb: 'openat',
        }),
        () => ({ fd, verb: 'close' }),
        () => ({ fd, verb: 'dup' }),
        () => ({
            dir,
            flags: draw([[], ['AT_SYMLINK_NOFOLLOW']]),
            name: pathOf(draw, random),
            verb: 'fstatat',
        }),
        () => ({ dir, mode: draw(modes), name, verb: 'mkdirat' }),
        () => ({ dir, mode: draw(modes), name, verb: 'mkdirat' }),
        () => ({ dir, flags: draw([[], ['AT_REMOVEDIR']]), name, verb: 'unlinkat' }),
        () => ({
            dir,
            flags: draw([[], [], ['RENAME_EXCLUSIVE'], ['RENAME_SWAP']]),
            from: name,
            to: draw(names),
            verb: 'renameat',
        }),
        () => ({ dir, mode: draw(modes), name, verb: 'fchmodat' }),
        () => ({ dir, name, verb: 'readlinkat' }),
        () => ({ dir, name, target: draw(targets), verb: 'symlinkat' }),
        () => ({ dir, name, target: draw(targets), verb: 'symlinkat' }),
        () => ({ dir, from: name, to: draw(names), verb: 'linkat' }),
        () => ({ fd, verb: 'readdir' }),
        () => ({ fd, flags: draw(locks), verb: 'flock' }),
        () => ({ count: draw([0, 3, 64]), fd, verb: 'read' }),
        () => ({ at: draw([0, 2, 9]), fd, text: draw(texts), verb: 'write' }),
        () => ({ fd, verb: 'fstat' }),
        () => ({ fd, mode: draw(modes), verb: 'fchmod' }),
        () => ({ fd, verb: 'fsync' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.lstat' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.stat' }),
        () => ({ mode: draw(modes), path: pathOf(draw, random), verb: 'boot.mkdir' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.rm' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.openFolder' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.openFile' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.readdir' }),
        () => ({ path: pathOf(draw, random), verb: 'boot.realpath' }),
        () => ({ mode: draw(modes), path: pathOf(draw, random), verb: 'boot.chmod' }),
        () => ({ mode: draw(modes), path: pathOf(draw, random), verb: 'boot.openExclusive' }),
    ];
    return checked(draw(verbs)());
}

// value: the sequence a seed draws, of `length` verbs, the same on every host.
export function sequenceOf(seed: number, length: number): readonly Step[] {
    const random = prng(seed);
    const draw: Draw = (among) =>
        among[Math.floor(random() * among.length)] as (typeof among)[number];
    const steps: Step[] = [];
    let opened = 0;
    for (let at = 0; at < length; at += 1) {
        const step = drawn(draw, random, opened);
        if (step.verb === 'openat' || step.verb === 'dup' || step.verb.startsWith('boot.open')) {
            opened += 1;
        }
        steps.push(step);
    }
    return steps;
}

// value: what a run of a sequence says: each verb's answer, made comparable across kernels, then the tree after it.
export type Told = { readonly answers: readonly string[]; readonly tree: readonly string[] };

// value: the verbs that may free a file: a name taken away, replaced, or the last descriptor of a file no name holds.
const freeing = new Set<Step['verb']>(['boot.rm', 'close', 'renameat', 'unlinkat']);

// value: a descriptor number no process of a run holds, which every kernel refuses as no descriptor (EBADF).
const unopened = 999_999;

// value: how a kernel's answers are made comparable: descriptors by the order they were opened in, files by the order
// they were first seen, the user by `me`, and what a system says of the device and the time it never says alike.
class Said {
    readonly #files = new Map<bigint, number>();
    readonly #handles: number[] = [];
    readonly #uid: number;

    constructor(uid: number) {
        this.#uid = uid;
    }

    readonly #closed = new Set<number>();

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

    // invariant: a file is one file while it lives, and its number is the file system's to give again once it is
    // freed (ext4 gives the last one freed, APFS never does): after a step that may free a file, files are told apart
    // afresh, so identity is compared between steps where no number can have been given again.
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

function flagsOf(door: Door, flags: readonly string[]): number {
    return flags.reduce((all, flag) => all + Number(Reflect.get(door.constants, flag)), 0);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: an answer said the same way whichever kernel gave it.
function told(kernel: Kernel, said: Said, step: Step, answer: unknown): string {
    if (!isRecord(answer)) {
        return String(answer);
    }
    if (typeof answer.errno === 'number') {
        return `errno ${kernel.named(answer.errno)}`;
    }
    const { value } = answer;
    if (value === undefined || value === null) {
        return 'done';
    }
    if (step.verb === 'openat' || step.verb === 'dup' || step.verb.startsWith('boot.open')) {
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
    return typeof value === 'string' ? value : String(value);
}

async function called(
    kernel: Kernel,
    door: Door,
    run: { held: number; root: string; said: Said },
    step: Step,
): Promise<unknown> {
    const { held, root, said } = run;
    const at = (path: string): string => `${root}/${path}`;
    switch (step.verb) {
        case 'boot.chmod': {
            return await kernel.boot.chmod(at(step.path), step.mode);
        }
        case 'boot.lstat': {
            return await kernel.boot.lstat(at(step.path));
        }
        case 'boot.mkdir': {
            return await kernel.boot.mkdir(at(step.path), step.mode);
        }
        case 'boot.openExclusive': {
            return await kernel.boot.openExclusive(at(step.path), step.mode);
        }
        case 'boot.openFile': {
            return await kernel.boot.openFile(at(step.path));
        }
        case 'boot.openFolder': {
            return await kernel.boot.openFolder(at(step.path));
        }
        case 'boot.readdir': {
            return await kernel.boot.readdir(at(step.path));
        }
        case 'boot.realpath': {
            const real = await kernel.boot.realpath(at(step.path));
            return 'value' in real ? { value: real.value.replace(root, '$root') } : real;
        }
        case 'boot.rm': {
            return await kernel.boot.rm(at(step.path));
        }
        case 'boot.stat': {
            return await kernel.boot.stat(at(step.path));
        }
        case 'close': {
            return await door.close(said.handleOf(step.fd, held));
        }
        case 'dup': {
            return await door.dup(said.handleOf(step.fd, held));
        }
        case 'fchmod': {
            return await kernel.boot.fchmod(said.handleOf(step.fd, held), step.mode);
        }
        case 'fchmodat': {
            return await door.fchmodat(said.handleOf(step.dir, held), step.name, step.mode);
        }
        case 'flock': {
            return await door.flock(said.handleOf(step.fd, held), flagsOf(door, step.flags));
        }
        case 'fstat': {
            return await kernel.boot.fstat(said.handleOf(step.fd, held));
        }
        case 'fstatat': {
            return await door.fstatat(
                said.handleOf(step.dir, held),
                step.name,
                flagsOf(door, step.flags),
            );
        }
        case 'fsync': {
            return await kernel.boot.fsync(said.handleOf(step.fd, held));
        }
        case 'linkat': {
            return await door.linkat(said.handleOf(step.dir, held), step.from, step.to);
        }
        case 'mkdirat': {
            return await door.mkdirat(said.handleOf(step.dir, held), step.name, step.mode);
        }
        case 'openat': {
            return await door.openat(
                said.handleOf(step.dir, held),
                step.name,
                flagsOf(door, step.flags),
                step.mode,
            );
        }
        case 'read': {
            return await kernel.boot.read(said.handleOf(step.fd, held), step.count);
        }
        case 'readdir': {
            return await door.readdir(said.handleOf(step.fd, held));
        }
        case 'readlinkat': {
            return await door.readlinkat(said.handleOf(step.dir, held), step.name);
        }
        case 'renameat': {
            return await door.renameat(
                said.handleOf(step.dir, held),
                step.from,
                step.to,
                flagsOf(door, step.flags),
            );
        }
        case 'symlinkat': {
            return await door.symlinkat(said.handleOf(step.dir, held), step.name, step.target);
        }
        case 'unlinkat': {
            return await door.unlinkat(
                said.handleOf(step.dir, held),
                step.name,
                flagsOf(door, step.flags),
            );
        }
        case 'write': {
            return await kernel.boot.write(
                said.handleOf(step.fd, held),
                new TextEncoder().encode(step.text),
                step.at,
            );
        }
    }
}

// value: the tree under the run's folder, each name with what the kernel says of it, a file with what it holds; a
// folder the kernel may not list is said so.
async function treeOf(kernel: Kernel, root: string, said: Said): Promise<readonly string[]> {
    const lines: string[] = [];
    const visit = async (path: string, shown: string): Promise<void> => {
        const stat = await kernel.boot.lstat(path);
        if ('errno' in stat) {
            lines.push(`${shown}: errno ${kernel.named(stat.errno)}`);
            return;
        }
        lines.push(`${shown}: ${said.stat(stat.value)}`);
        if (stat.value.kind === 'folder') {
            const inside = await kernel.boot.readdir(path);
            if ('errno' in inside) {
                lines.push(`${shown}/: errno ${kernel.named(inside.errno)}`);
                return;
            }
            for (const name of inside.value.toSorted()) {
                await visit(`${path}/${name}`, `${shown}/${name}`);
            }
        }
    };
    await visit(root, '$root');
    return lines;
}

// value: a sequence run on a kernel whose door is loaded, from the folder of the run held by its descriptor: every
// answer, made comparable, and the tree after them; every descriptor it opened is closed at the end.
export async function replayed(
    kernel: Kernel,
    door: Door,
    root: string,
    steps: readonly Step[],
): Promise<Told> {
    const said = new Said(kernel.self.uid);
    const opened = await kernel.boot.openFolder(root);
    if ('errno' in opened) {
        throw new Error(`the run's folder cannot be held: ${kernel.named(opened.errno)}`);
    }
    const run = { held: opened.value, root, said };
    const answers: string[] = [];
    const handles: number[] = [];
    for (const step of steps) {
        const answer = await called(kernel, door, run, step);
        if (
            (step.verb === 'openat' || step.verb === 'dup' || step.verb.startsWith('boot.open')) &&
            isRecord(answer) &&
            typeof answer.value === 'number'
        ) {
            handles.push(answer.value);
        }
        if (step.verb === 'close' && isRecord(answer) && 'value' in answer) {
            said.closed(step.fd);
        }
        answers.push(told(kernel, said, step, answer));
        if (freeing.has(step.verb) && isRecord(answer) && 'value' in answer) {
            said.forget();
        }
    }
    said.forget();
    const tree = await treeOf(kernel, root, said);
    for (const [at, fd] of [opened.value, ...handles].entries()) {
        if (said.handleOf(at, opened.value) !== unopened) {
            await kernel.boot.close(fd);
        }
    }
    return { answers, tree };
}

// value: where two runs of one sequence first part: the step and both answers, or the tree; nothing when they agree.
export function parted(real: Told, emulated: Told, steps: readonly Step[]): string | undefined {
    for (const [at, answer] of real.answers.entries()) {
        if (emulated.answers[at] !== answer) {
            return `step ${String(at + 1)} ${JSON.stringify(steps[at])}: the real kernel answered ${answer}, the emulated one ${String(emulated.answers[at])}`;
        }
    }
    const tree = real.tree.join('\n');
    const other = emulated.tree.join('\n');
    return tree === other
        ? undefined
        : `the tree after: the real kernel holds\n${tree}\nthe emulated one\n${other}`;
}
