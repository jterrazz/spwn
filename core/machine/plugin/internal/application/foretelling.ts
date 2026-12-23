import type { Machine } from '../../../../extension/machine.ts';
import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstallInput, MoveInput, PluginsInput, UpdateInput } from '../../contract/inputs.ts';
import { listsFolder } from './archive.ts';
import { asUser } from './guarding.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';
import { onMac } from './running.ts';

// value: what each act on the plugins of a machine would do.
export type Foresees = {
    readonly install: (context: Context, input: InstallInput) => Promise<Plan>;
    readonly move: (context: Context, input: MoveInput) => Promise<Plan>;
    readonly remove: (context: Context, input: PluginsInput) => Promise<Plan>;
    readonly update: (context: Context, input: UpdateInput) => Promise<Plan>;
};

// value: what reading a plan writes itself: the lists of apt, in the user's caches, when a step asks apt for a name.
function readInto(acts: readonly Act[]): readonly string[] {
    return acts.some((act) => act.exact?.way === 'apt') ? [`~/${listsFolder}`] : [];
}

// invariant: a step is said as the act says it once run, with its plugin, whether it runs as root, and why its writes
// cannot be said; a plan the guard would refuse before any step is refused here in the same words.
export async function foretold(
    context: Context,
    handed: Handed,
    machine: Machine,
    { acts, notices }: { readonly acts: readonly Act[]; readonly notices: readonly string[] },
): Promise<Plan> {
    asUser(handed, acts);
    await onMac(context, handed, machine, acts);
    const steps = acts.map(({ plugin, step }) => {
        const [why, unknown] = step.unknown();
        const root = step.root() ? ', as root' : '';
        return `${plugin}: ${step.does()}${root}${unknown ? ` (${why})` : ''}`;
    });
    return {
        steps: [...steps, ...notices],
        writes: [...new Set([...acts.flatMap(({ step }) => step.files()), ...readInto(acts)])],
    };
}
