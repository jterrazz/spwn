import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: the key of a call's context that holds when its reader took what was written to it.
const key = Symbol('drained');

type Drained = () => Promise<void>;

function waits(held: unknown): held is Drained {
    return typeof held === 'function';
}

// value: a context whose call can wait for its reader; the same one where the connection does not know its reader.
export function drainingOn(context: Context, taken: Drained | undefined): Context {
    return taken === undefined ? context : withValue(context, key, taken);
}

// value: answers once nothing written to the reader of this call waits for it, or once that reader is gone; at once for
// a call answered in this process.
export async function drained(context: Context): Promise<void> {
    const held = value(context, key);
    if (waits(held)) {
        await held();
    }
}
