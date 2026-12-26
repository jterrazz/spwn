import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: what is told the words of a program as they come, its output's and its errors' alike, in pieces cut anywhere,
// and how long that program may go on: `within` milliseconds from its start, then as many as `hear` last answered, from
// the piece it answered them to; an answer of none leaves the bound as it stands. `spent` is told once it passed, and
// ends the program or not. `holds` keeps the input of a program of a guest open: one empty line, then nothing until its
// end, which comes when the program is over or when whoever hears it is gone, even killed.
export type Hearing = {
    readonly hear: (said: string) => number | undefined;
    readonly holds?: true;
    readonly spent: () => void;
    readonly within: number;
};

// value: the key of a context that holds what hears the program of one command as it runs.
const hearer = Symbol('hearing');

class Hearer {
    readonly hearing: Hearing;

    constructor(hearing: Hearing) {
        this.hearing = hearing;
    }
}

// invariant: what a program says as it runs may hold a secret, so it is told to the one that asked and to nothing else.
export function hearingOn(context: Context, hearing: Hearing): Context {
    return withValue(context, hearer, new Hearer(hearing));
}

// value: what hears the programs this context runs, none when nobody asked to.
export function hearerOf(context: Context): Hearing | undefined {
    const held = value(context, hearer);
    return held instanceof Hearer ? held.hearing : undefined;
}
