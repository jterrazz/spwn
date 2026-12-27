import { value, withValue } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';

// value: the act on an image that programs are run for, and the guest it fetches or builds.
export type Work = { readonly act: 'build' | 'fetch'; readonly guest: string };

// value: a program an earlier engine started for such an act that still runs, by the name of what was kept of it.
export type Orphan = Work & { readonly kept: string };

// value: the programs earlier engines left running for the images: the ones there are now, and what ends one.
// invariant: only a program the engine itself started is ever listed, and only one listed can be ended.
export type Works = {
    readonly end: (context: Context, one: Orphan) => Promise<void>;
    readonly left: (context: Context) => Promise<readonly Orphan[]>;
};

// value: the key of a call's context that holds the work its programs are run for.
const working = Symbol('hypervisor.work');

class Doing {
    readonly work: Work;

    constructor(work: Work) {
        this.work = work;
    }
}

export function workOf(context: Context): undefined | Work {
    const held = value(context, working);
    return held instanceof Doing ? held.work : undefined;
}

// invariant: the work begun first is the one its programs are run for: the base fetched for a build is the build's.
export function workingOn(context: Context, work: Work): Context {
    return workOf(context) === undefined ? withValue(context, working, new Doing(work)) : context;
}
