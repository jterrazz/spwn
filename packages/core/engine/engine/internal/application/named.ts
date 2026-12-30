import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Button } from '../../../../kernel/page/button.ts';
import type { Fans } from '../../../host/host.ts';
import type { Fleet } from './machinery.ts';
import { reachedOf } from './opened.ts';

// value: the machines as the tree and every other reader name them, read from the fleet the machinery settled: the ones
// `here` whatever the names answer, the names the tree lists, and the names themselves; none where it gives none. And
// the remedy the fleet knows for a refusal of the names, none where it knows none, and the mark a face is served with a
// machine, empty for This Mac and where nothing tells it from the next.
export function namedOf(fleet: () => Fleet): {
    readonly here: readonly string[];
    readonly known: (context: Context, machine: string) => Promise<string>;
    readonly listed: (context: Context) => Promise<readonly string[]>;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly remedy: (error: unknown) => Button | undefined;
} {
    return {
        here: fleet().here ?? [],
        known: async (context, machine) => {
            const found =
                machine === thisMac ? undefined : await fleet().resolve?.(context, machine);
            return found?.seen ?? '';
        },
        listed: async (context) =>
            await ((fleet().listed ?? fleet().names)?.(context) ?? Promise.resolve([])),
        machines: async (context) => await (fleet().names?.(context) ?? Promise.resolve([])),
        remedy: (error) => fleet().remedy?.(error),
    };
}

// value: what a read that fans is made with: every machine of this Mac by its name, the ones `here` first, each once,
// and the timer of this Mac.
export function fansOf(fleet: () => Fleet): Fans {
    return {
        after: (ms, done) => {
            const timer = setTimeout(done, ms);
            return () => {
                clearTimeout(timer);
            };
        },
        names: async (context) => {
            const { here, machines } = namedOf(fleet);
            return [...new Set([...here, ...(await machines(context))])];
        },
    };
}

// value: the id of the machine a word names, as an act the owner asks finds it.
export function identifiedBy(
    fleet: () => Fleet,
): (context: Context, word: string) => Promise<string> {
    return async (context, word) => await reachedOf(fleet).locate(context, word);
}
