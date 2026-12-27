import { value, withValue } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

const toldBy = Symbol('told by');

// value: what says, as an act ends, whether another act that waits for it tells its end in its place.
class Told {
    readonly now: () => boolean;

    constructor(now: () => boolean) {
        this.now = now;
    }
}

export function toldElsewhere(context: Context, now: () => boolean): Context {
    return withValue(context, toldBy, new Told(now));
}

export function isTold(context: Context): boolean {
    const by = value(context, toldBy);
    return by instanceof Told && by.now();
}
