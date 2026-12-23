import type { GuestRun } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../../kernel/failure/mode.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';

// value: one guest of the hypervisor opened: its name, and the hypervisor that runs it.
export type At = { readonly name: string; readonly opened: Hypervisor };

// value: the words of an error, as its message says them.
export function words(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: a failure joined to the one that followed it, the first kept as the cause a caller reads, as Go's
// `errors.Join` keeps both; nothing followed leaves the first as it is.
export function joined(first: unknown, second: unknown): unknown {
    if (second === undefined) {
        return first;
    }
    return new Error(`${words(first)}\n${words(second)}`, { cause: first });
}

// value: the same context, which nothing ends, as Go's `context.WithoutCancel`.
export function withoutCancel(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// value: whether the error is that one, or carries it along its causes, as Go's `errors.Is` finds it.
export function carries(error: unknown, wanted: Error): boolean {
    for (let at: unknown = error; at instanceof Error; at = at.cause) {
        if (at === wanted) {
            return true;
        }
    }
    return false;
}

// value: whether the first failure along the error's causes is of that mode, as Go's `errors.As` finds it.
export function is(error: unknown, mode: Mode): boolean {
    return held(error)?.mode.code === mode.code;
}

// value: a guest's own run of a command's words, over the hypervisor's channel.
export function channel(at: At): GuestRun {
    return async (context, argv, input) => {
        const ran = await at.opened.exec(context, at.name, argv, { input });
        return { errors: ran.errors ?? '', exit: ran.exit, output: ran.output };
    };
}

// value: the guest stopped hard, on a context nothing ends; what failed in stopping it, or nothing.
export async function halted(context: Context, at: At): Promise<unknown> {
    try {
        await at.opened.stop(withoutCancel(context), at.name);
        return undefined;
    } catch (error) {
        return error;
    }
}

// value: whether the time passed, false when the context ended first.
export async function paused(context: Context, ms: number): Promise<boolean> {
    if (context.signal.aborted) {
        return false;
    }
    return await new Promise((resolve) => {
        const ended = (): void => {
            clearTimeout(timer);
            resolve(false);
        };
        const timer = setTimeout(() => {
            context.signal.removeEventListener('abort', ended);
            resolve(true);
        }, ms);
        context.signal.addEventListener('abort', ended, { once: true });
    });
}

// value: how often a watch looks at the fleet, in milliseconds.
const every = 1000;
const quiet = 30_000;

type Hints = {
    readonly since: AbortSignal;
    readonly changes: () => AbortSignal;
    readonly stamp: () => Promise<string | undefined>;
};

async function slept(
    context: Context,
    signal: AbortSignal,
    step: number,
    pause: typeof paused,
): Promise<boolean> {
    const sleeping = { ...context, signal: AbortSignal.any([context.signal, signal]) };
    return ((await pause(sleeping, step)) || signal.aborted) && !context.signal.aborted;
}

// invariant: capture the next wake before reading. An act during a list earns another pass without overlapping it.
export async function watched(
    context: Context,
    changed: () => Promise<boolean>,
    pause = paused,
    given?: Hints,
): Promise<void> {
    const hints = given ?? {
        since: context.signal,
        changes: () => context.signal,
        stamp: async () => await Promise.resolve<string | undefined>(undefined),
    };
    let wait = every;
    let left = wait;
    let signal = hints.since;
    let stamp = await hints.stamp();
    while (!context.signal.aborted) {
        const step = Math.min(left, 4000);
        if (!(await slept(context, signal, step, pause))) {
            return;
        }
        left -= step;
        const next = await hints.stamp();
        if (left > 0 && !signal.aborted && next === stamp) {
            continue;
        }
        signal = hints.changes();
        stamp = next;
        // invariant: a steady stamp covers the short checks between full lists. Without it, back off gradually.
        const later = next === undefined ? Math.min(quiet, wait * 2) : quiet;
        wait = (await changed()) ? every : later;
        left = wait;
    }
}

// value: the time of the clock in UTC, as Go's RFC 3339 writes it: to the second, ending in Z.
export function utc(clock: () => Date): string {
    return clock()
        .toISOString()
        .replace(/\.\d{3}Z$/u, 'Z');
}
