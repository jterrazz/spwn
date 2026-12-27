import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import { running as guestRuns } from '../../../../hypervisor/contract/modes.ts';
import { running } from '../../../contract/modes.ts';

export function is(error: unknown, mode: Mode): boolean {
    return held(error)?.mode.code === mode.code;
}

// value: a context whose cancel no longer reaches what is undone after a failure, as Go's `context.WithoutCancel`.
export function uncancelled(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : JSON.stringify(error);
}

// value: one error of several, as Go's `errors.Join` makes it: the first alone when no other is, else all of them,
// their words one per line, the first as the cause a failure is found by.
export function joined(first: unknown, ...more: readonly unknown[]): unknown {
    const all = [first, ...more].filter((one) => one !== undefined);
    if (all.length <= 1) {
        return all[0];
    }
    return new AggregateError(all, all.map(wordsOf).join('\n'), { cause: first });
}

// value: what an act threw, or nothing when it ended.
export async function attempt(act: Promise<unknown>): Promise<unknown> {
    let thrown: unknown;
    try {
        await act;
    } catch (error) {
        thrown = error ?? new Error('it failed and said nothing');
    }
    return thrown;
}

// value: a guest the hypervisor refuses as running, said as the image's own refusal.
export function refused(name: string, error: unknown): unknown {
    return is(error, guestRuns) ? running.of(name) : error;
}
