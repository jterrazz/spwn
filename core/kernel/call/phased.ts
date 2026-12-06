import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: the three phases a make runs in, as the engine that runs it hands them (plan amendment 174,
// JUDGEMENT-2026-12-05 section 1.4): the claim of its name and its record, the fetch of its absent image, followed and
// never held, and the make of its guest from the image.
// invariant: no phase holds what another takes: a make's intent between two phases lives in its record alone.
export type Phases = {
    readonly claimed: <T>(work: () => Promise<T>) => Promise<T>;
    readonly fetched: (image: string) => Promise<void>;
    readonly made: <T>(
        guests: { readonly id: string; readonly image: string },
        work: () => Promise<T>,
    ) => Promise<T>;
};

// value: the phases of a make no engine stages: each runs its work as it comes, and no image is fetched.
const unstaged: Phases = {
    claimed: async (work) => await work(),
    fetched: async () => {
        await Promise.resolve();
    },
    made: async (_guests, work) => await work(),
};

// value: the key of a call's context that holds the phases its make runs in.
const stager = Symbol('phased');

class Stager {
    readonly phases: Phases;

    constructor(phases: Phases) {
        this.phases = phases;
    }
}

// value: a context whose make runs in the phases handed.
export function phasedOn(context: Context, phases: Phases): Context {
    return withValue(context, stager, new Stager(phases));
}

// value: the phases the make this context answers runs in, each running its work as it comes when no engine staged it.
export function phased(context: Context): Phases {
    const held = value(context, stager);
    return held instanceof Stager ? held.phases : unstaged;
}
