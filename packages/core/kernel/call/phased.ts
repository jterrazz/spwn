import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import type { Beside } from './beside.ts';

// value: the three phases a make runs in, as the engine that runs it hands them: the claim of its name, its record and
// the use of the image named, which a Machinefile may name alone, which answers the id it took, the fetch of its absent
// image, followed and never held, which answers why that fetch failed, none when it did not, and the make of its guest
// from the image, handed what runs its copy beside the others; then the token its claim writes in the record, and the
// claim's keys taken again to take that record back, whatever cancelled the make. invariant: no phase holds what
// another takes: a make's intent between two phases lives in its record alone, and the record is the make's only while
// it holds the make's token. invariant: the id a claim answers is the one its operation is told by: an engine acks the
// make only once its claim took that id, so a make refused at its claim is refused before any ack.
export type Phases = {
    readonly claimed: (work: () => Promise<string>, image: string) => Promise<string>;
    readonly fetched: (image: string) => Promise<unknown>;
    readonly made: <T>(
        guests: { readonly id: string; readonly image: string },
        work: (beside: Beside) => Promise<T>,
    ) => Promise<T>;
    readonly token: string;
    readonly undone: <T>(work: () => Promise<T>) => Promise<T>;
};

// value: the phases of a make no engine stages: each runs its work as it comes, no image is fetched, and it holds no
// token, since no engine runs another make beside it.
function unstaged(): Phases {
    return {
        claimed: async (work) => await work(),
        fetched: async () => await Promise.resolve<unknown>(undefined),
        made: async (_guests, work) => await work(async (part) => await part()),
        token: '',
        undone: async (work) => await work(),
    };
}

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
    return held instanceof Stager ? held.phases : unstaged();
}
