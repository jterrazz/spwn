import type { Context } from '@spwn/core/extension';
import { messageOf } from '@spwn/test/double';

export const context: Context = { signal: new AbortController().signal, values: new Map() };

function unwrapped(error: unknown): unknown {
    if (error instanceof Error && 'unwrap' in error && typeof error.unwrap === 'function') {
        const inner: unknown = Reflect.apply(error.unwrap, error, []);
        return inner;
    }
    return undefined;
}

// value: the sentence a refusal was said in, each error it wraps read on the way, so a refusal of an emulated system
// the failure carries is read by the proof.
function readWhole(error: unknown): string {
    const sentence = messageOf(error);
    for (let inner = unwrapped(error); inner !== undefined; inner = unwrapped(inner)) {
        messageOf(inner);
    }
    return sentence;
}

// value: what a promise answered, or the sentence it was refused with.
export async function said<T>(promise: Promise<T>): Promise<string | T> {
    try {
        return await promise;
    } catch (error) {
        return readWhole(error);
    }
}
