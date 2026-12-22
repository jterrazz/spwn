import { value, withValue } from './context.ts';
import type { Context } from './context.ts';

// value: what the parts of one piece of work share while it lasts, each thing by what it is of, and what is done as it
// ends.
export class Shared {
    readonly kept = new Map<object, unknown>();
    readonly #ends: (() => Promise<void>)[] = [];
    #over = false;

    get over(): boolean {
        return this.#over;
    }

    ending(act: () => Promise<void>): void {
        this.#ends.push(act);
    }

    async end(): Promise<void> {
        this.#over = true;
        for (const act of this.#ends.splice(0)) {
            await act();
        }
    }
}

const sharedKey = Symbol('what the parts of one piece of work share');

// invariant: what the parts of one piece of work share ends with it, however it ends: the next one, an apply after the
// plan it was shown among them, reads everything again.
export async function asOne<T>(
    context: Context,
    work: (context: Context) => Promise<T>,
): Promise<T> {
    const shared = new Shared();
    try {
        return await work(withValue(context, sharedKey, shared));
    } finally {
        await shared.end();
    }
}

// value: what a part shares with the others of its work; none once the work ended, or for a part asked alone.
export function sharedOf(context: Context): Shared | undefined {
    const held = value(context, sharedKey);
    return held instanceof Shared && !held.over ? held : undefined;
}
