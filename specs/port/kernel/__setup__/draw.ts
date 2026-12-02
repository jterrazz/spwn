import { refusedName } from '@spwn/specs/systems/kernel';

import { opens } from './steps.ts';
import type { Step } from './steps.ts';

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

const modulus = 2_147_483_647;

// value: a seeded draw, the same numbers for the same seed on every host: a Lehmer generator, its first draws let go so
// that seeds next to each other part at once.
function prng(seed: number): () => number {
    let state = seed % modulus || 1;
    const next = (): number => {
        state = (state * 48_271) % modulus;
        return state;
    };
    for (let burned = 0; burned < 8; burned += 1) {
        next();
    }
    return () => next() / modulus;
}

type Draw = <T>(among: readonly T[]) => T;

interface Drawing {
    readonly draw: Draw;
    readonly random: () => number;
}

interface Place {
    readonly dir: number;
    readonly fd: number;
    readonly name: string;
}

function pathOf({ draw, random }: Drawing): string {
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

function inFolders(drawing: Drawing, { dir, name }: Place): readonly (() => Step)[] {
    const { draw } = drawing;
    const open = (): Step => ({
        dir,
        flags: ['O_NONBLOCK', ...draw(accesses), ...draw(extras)],
        mode: draw(modes),
        name,
        verb: 'openat',
    });
    const make = (): Step => ({ dir, mode: draw(modes), name, verb: 'mkdirat' });
    const symlink = (): Step => ({ dir, name, target: draw(targets), verb: 'symlinkat' });
    return [
        open,
        open,
        make,
        make,
        symlink,
        symlink,
        () => ({
            dir,
            flags: draw([[], ['AT_SYMLINK_NOFOLLOW']]),
            name: pathOf(drawing),
            verb: 'fstatat',
        }),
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
        () => ({ dir, from: name, to: draw(names), verb: 'linkat' }),
    ];
}

function onDescriptors({ draw }: Drawing, { fd }: Place): readonly (() => Step)[] {
    return [
        () => ({ fd, verb: 'close' }),
        () => ({ fd, verb: 'dup' }),
        () => ({ fd, verb: 'readdir' }),
        () => ({ fd, flags: draw(locks), verb: 'flock' }),
        () => ({ count: draw([0, 3, 64]), fd, verb: 'read' }),
        () => ({ at: draw([0, 2, 9]), fd, text: draw(texts), verb: 'write' }),
        () => ({ fd, verb: 'fstat' }),
        () => ({ fd, mode: draw(modes), verb: 'fchmod' }),
        () => ({ fd, verb: 'fsync' }),
    ];
}

function onPaths(drawing: Drawing): readonly (() => Step)[] {
    const { draw } = drawing;
    const path = (): string => pathOf(drawing);
    return [
        () => ({ path: path(), verb: 'boot.lstat' }),
        () => ({ path: path(), verb: 'boot.stat' }),
        () => ({ mode: draw(modes), path: path(), verb: 'boot.mkdir' }),
        () => ({ path: path(), verb: 'boot.rm' }),
        () => ({ path: path(), verb: 'boot.openFolder' }),
        () => ({ path: path(), verb: 'boot.openFile' }),
        () => ({ path: path(), verb: 'boot.readdir' }),
        () => ({ path: path(), verb: 'boot.realpath' }),
        () => ({ mode: draw(modes), path: path(), verb: 'boot.chmod' }),
        () => ({ mode: draw(modes), path: path(), verb: 'boot.openExclusive' }),
    ];
}

function drawn(drawing: Drawing, opened: number): Step {
    const { draw, random } = drawing;
    const place: Place = {
        dir: handle(random, opened),
        fd: handle(random, opened),
        name: draw(names),
    };
    const verbs = [
        ...inFolders(drawing, place),
        ...onDescriptors(drawing, place),
        ...onPaths(drawing),
    ];
    return checked(draw(verbs)());
}

// value: the sequence a seed draws, of `length` verbs, the same on every host.
export function sequenceOf(seed: number, length: number): readonly Step[] {
    const random = prng(seed);
    const draw: Draw = (among) => {
        const picked = among[Math.floor(random() * among.length)];
        if (picked === undefined) {
            throw new Error('nothing to draw among');
        }
        return picked;
    };
    const steps: Step[] = [];
    let opened = 0;
    for (let at = 0; at < length; at += 1) {
        const step = drawn({ draw, random }, opened);
        if (opens(step)) {
            opened += 1;
        }
        steps.push(step);
    }
    return steps;
}
