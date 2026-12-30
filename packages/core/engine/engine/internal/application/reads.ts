import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Here } from '../../../host/host.ts';
import type { Fleet, Given } from './machinery.ts';

// value: the title a face shows a machine by: for a machine always there, This Mac on a Mac, the name the first run
// gave it, read when it is asked; none for any other machine, before a name was given, or where no machinery reads one.
async function titleOf(
    context: Context,
    always: readonly string[],
    here: Here | undefined,
    machine: string,
): Promise<string | undefined> {
    const [name, given] =
        here !== undefined && always.includes(machine) ? await here(context) : ['', false];
    return given ? name : undefined;
}

// value: what the machinery settled that a read of a machine asks: the machines, and the name the first run gave This Mac.
type Settled = { readonly fleet: Fleet; readonly here?: Here };

// invariant: a machine is stopped only when the machinery says so, and one it could not say of is not.
export async function isStopped(
    fleet: Pick<Fleet, 'stopped'>,
    context: Context,
    machine: string,
): Promise<boolean> {
    return await (fleet.stopped?.(context, machine) ?? Promise.resolve(false)).catch(() => false);
}

// invariant: a machine is stopped, or holds a size, only when the machinery says so; the machinery that cannot say, or refuses,
// leaves every read of it as it was: a machine that runs, holding none. A machine read stopped is told to `seen`, so
// what it is is asked again after its next start. It is shown by a title only when the machinery says it is always there
// and the first run named it.
export function readsOf(
    settled: () => Settled,
    seen: { readonly stopped: (machine: string) => void },
): Pick<Given, 'reads' | 'sized' | 'stopped'> & {
    // value: the name this Mac's first run kept, as the machinery keeps it (`Machinery.here`); '' while none is.
    readonly called: (context: Context) => Promise<string>;
    readonly titled: Given['reads']['titled'];
} {
    const fleet = (): Fleet => settled().fleet;
    const reads: Given['reads'] = {
        sized: async (context, machine) =>
            await (fleet().sized?.(context, machine) ?? Promise.resolve({})).catch(() => ({})),
        titled: async (context, machine) =>
            await titleOf(context, fleet().here ?? [], settled().here, machine),
    };
    return {
        ...reads,
        called: async (context) => {
            const [name] = (await settled().here?.(context)) ?? [''];
            return name;
        },
        reads,
        stopped: async (context, machine) => {
            const stopped = await isStopped(fleet(), context, machine);
            if (stopped) {
                seen.stopped(machine);
            }
            return stopped;
        },
    };
}
