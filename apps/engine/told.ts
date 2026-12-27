import { value, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

const toldBy = Symbol('told by');

// value: what says, as an act ends after `took` milliseconds, whether another act that waits for it tells its end in its place.
class Told {
    readonly now: (took: number) => boolean;

    constructor(now: (took: number) => boolean) {
        this.now = now;
    }
}

export function toldElsewhere(context: Context, now: (took: number) => boolean): Context {
    return withValue(context, toldBy, new Told(now));
}

export function isTold(context: Context, took: number): boolean {
    const by = value(context, toldBy);
    return by instanceof Told && by.now(took);
}
