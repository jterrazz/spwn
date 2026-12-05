import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Button } from '../../../../kernel/page/button.ts';
import type { Here } from '../../../host/host.ts';
import type { Fleet } from './spaces.ts';

// value: the title a face shows a machine by: for a machine always there, This Mac on a Mac, the name the first run
// gave it, read when it is asked; none for any other machine, before a name was given, or where no space reads one
// (QA-FINAL-B's F3).
export function titledOf(
    fleet: () => Fleet,
    here: () => Here | undefined,
): (context: Context, machine: string) => Promise<string | undefined> {
    return async (context, machine) => {
        const named = here();
        if (named === undefined || !(fleet().here ?? []).includes(machine)) {
            return undefined;
        }
        const [name, given] = await named(context);
        return given ? name : undefined;
    };
}

// value: the machines as the tree and every other reader name them, read from the fleet the space settled: the ones
// `here` whatever the names answer, the names the tree lists, and the names themselves; none where it gives none. And
// the remedy the fleet knows for a refusal of the names, none where it knows none.
export function namedOf(fleet: () => Fleet): {
    readonly here: readonly string[];
    readonly listed: (context: Context) => Promise<readonly string[]>;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly remedy: (error: unknown) => Button | undefined;
} {
    return {
        here: fleet().here ?? [],
        listed: async (context) =>
            await ((fleet().listed ?? fleet().names)?.(context) ?? Promise.resolve([])),
        machines: async (context) => await (fleet().names?.(context) ?? Promise.resolve([])),
        remedy: (error) => fleet().remedy?.(error),
    };
}
