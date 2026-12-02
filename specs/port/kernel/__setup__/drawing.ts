import { refusedName } from '@spwn/specs/systems/kernel';

import type { Step } from './steps.ts';

// invariant: the fuzz draws from a domain fixed before any run: names of one step, some case-twins and one that holds
// a separator; paths of up to three of them; link texts among the same, relative, so nothing is ever named from the
// root or climbs out of the run's folder; modes of the nine bits and one past the twelve; flags every system names; an
// open always asks not to wait, as a pipe opened otherwise would wait forever on the real kernel, and never asks to
// make a folder, which no verb of the door does.
export const names = ['a', 'b', 'c', 'A', 'x', 'a/b'];
export const plainNames = ['a', 'b', 'c', 'x'];
export const pathSteps = ['a', 'b', 'c', 'A', 'x', '.'];
export const targets = ['a', 'b', 'c', 'x', 'a/b', 'missing', '.'];
export const modes = [
    0, 0o100, 0o200, 0o300, 0o400, 0o500, 0o600, 0o644, 0o700, 0o755, 0o777, 0o1_0000,
];
export const texts = ['', 'x', 'hello'];
export const exclusive = ['LOCK_EX', 'LOCK_NB'];
export const shared = ['LOCK_SH', 'LOCK_NB'];

// value: the flags of an open that makes a file when none is at the name, and of one that holds a folder.
export const making = ['O_NONBLOCK', 'O_RDWR', 'O_CREAT', 'O_NOFOLLOW'];
export const holding = ['O_NONBLOCK', 'O_RDONLY', 'O_DIRECTORY', 'O_NOFOLLOW'];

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

// value: what a run has seen of its handles when the next step is drawn: how many opens answered a descriptor, and the
// handles still open among them (0, the folder of the run, always is).
export type Seen = { readonly live: readonly number[]; readonly opened: number };

// value: a step made when its turn comes, from what the run has seen by then.
export type Make = (seen: Seen) => Step;

export type Draw = <T>(among: readonly T[]) => T;

export interface Drawing {
    readonly chance: (odds: number) => boolean;
    readonly draw: Draw;
    readonly random: () => number;
}

export function drawingOf(seed: number): Drawing {
    const random = prng(seed);
    const draw: Draw = (among) => {
        const picked = among[Math.floor(random() * among.length)];
        if (picked === undefined) {
            throw new Error('nothing to draw among');
        }
        return picked;
    };
    return { chance: (odds) => random() < odds, draw, random };
}

export function pathOf({ draw, random }: Drawing): string {
    const length = 1 + Math.floor(random() * 3);
    return Array.from({ length }, () => draw(pathSteps)).join('/');
}

// invariant: a handle drawn is mostly one the run holds open (0, the folder of the run, or a descriptor an open gave
// it), and now and then any handle up to one past the last open, so that a closed or never given descriptor is still
// asked for.
export function handleOf({ chance, draw, random }: Drawing, seen: Seen): number {
    if (chance(0.85)) {
        return draw([0, ...seen.live]);
    }
    return Math.floor(random() * (seen.opened + 2));
}

// invariant: a close is never drawn on the folder of the run, which every later verb of the run stands on; it is drawn
// on a descriptor the run holds open, and now and then on one closed or never given.
export function closable({ chance, draw, random }: Drawing, seen: Seen): number {
    if (chance(0.85) && seen.live.length > 0) {
        return draw(seen.live);
    }
    return 1 + Math.floor(random() * (seen.opened + 1));
}

// value: a handle no run is ever given, which every kernel answers as no descriptor (EBADF).
export const neverGiven = 999;

// value: the handle a scene's open was given, or one never given when it was refused.
export function given(seen: Seen, mine: number): number {
    return seen.opened >= mine ? mine : neverGiven;
}

// invariant: a name a sequence would hand a kernel from the root, or one that climbs, is refused as it is drawn: the
// draw fails, and nothing reaches any kernel with it.
export function checked<S extends Step>(step: S): S {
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
