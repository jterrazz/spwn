import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: what a step of an operation measures, only where its source gives the number: a whole
// percent a program printed, and the bytes of what it works on when the program said them, as it writes them.
export type Measure = { readonly kind: 'percent'; readonly size?: number; readonly value: number };

// value: what a person needs while a step waits for them: the page they open, and the code they give it when it asks for
// one. It is for their eyes, while that step runs: it is told as a measure is and kept nowhere.
export type Shown = { readonly address: string; readonly code?: string | undefined };

// value: the progress an operation's work tells as it goes: a step it begins, which ends the one
// before, the measure of the step that runs, what that step shows a person, and the part of its call it does.
export type Progress = {
    readonly measure: (measure: Measure) => void;
    readonly part?: (name: string) => void;
    readonly show?: (shown: Shown) => void;
    readonly step: (name: string) => void;
};

// value: the key of a call's context that holds the progress of the operation it runs.
const progressed = Symbol('progress');

class Held {
    readonly progress: Progress;

    constructor(progress: Progress) {
        this.progress = progress;
    }
}

const silent: Progress = { measure: () => undefined, step: () => undefined };

// value: a context whose work tells its operation's progress through the one handed.
export function progressingOn(context: Context, progress: Progress): Context {
    return withValue(context, progressed, new Held(progress));
}

// value: the progress of the operation this context runs; the work of no operation tells its progress to nobody.
export function progressOf(context: Context): Progress {
    const held = value(context, progressed);
    return held instanceof Held ? held.progress : silent;
}
