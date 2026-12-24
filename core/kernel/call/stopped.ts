import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';

// value: the fetch that goes on once the make that followed it is stopped: its image, and why it was left, another make
// waits for it (`awaited`), its owner asked for it (`asked`), or it was told to end and had not in time (`ending`).
export type Left = {
    readonly image: string;
    readonly why: 'asked' | 'awaited' | 'ending';
};

// value: what cancels the make that runs under a token, as the engine hands it to every act (plan amendment 179), and
// answers the fetch it followed that goes on, none when nothing of it does; a token no running make holds cancels
// nothing.
export type Stop = (token: string) => Promise<Left | undefined>;

// value: the key of a call's context that holds what cancels a make by its token.
const stopper = Symbol('stopping');

class Stopper {
    readonly stop: Stop;

    constructor(stop: Stop) {
        this.stop = stop;
    }
}

// value: a context whose acts cancel a make by its token through the stop handed.
export function stoppingOn(context: Context, stop: Stop): Context {
    return withValue(context, stopper, new Stopper(stop));
}

// value: what cancels the make of a token for the act this context answers; an act no engine runs cancels nothing.
export function stopping(context: Context): Stop {
    const held = value(context, stopper);
    return held instanceof Stopper
        ? held.stop
        : async (): Promise<undefined> => {
              await Promise.resolve();
              return undefined;
          };
}
