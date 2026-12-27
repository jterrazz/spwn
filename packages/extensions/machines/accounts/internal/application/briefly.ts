import { hearingOn, withCancel } from '@spwn/core/extension';
import type { Context } from '@spwn/core/extension';

// value: how long a machine has to answer, once a sign-in was cut on it, in milliseconds.
const within = 5000;

// value: what was answered in that time, or why nothing was, `late` when the time passed.
export type Brief<T> = { readonly answer: T } | { readonly late: boolean; readonly why: unknown };

// value: a context no cancel reaches, for the little that is still owed to a person once an act was cancelled.
export function uncancelled(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

export async function briefly<T>(
    context: Context,
    work: (own: Context) => Promise<T>,
): Promise<Brief<T>> {
    const [own, end] = withCancel(context);
    let late = false;
    const spent = (): void => {
        late = true;
        end();
    };
    try {
        return { answer: await work(hearingOn(own, { hear: () => undefined, spent, within })) };
    } catch (error) {
        return { late, why: error };
    }
}
