import type { Witness } from '../../../../engine/host/told.ts';
import { byBytes } from '../../../../kernel/call/json.ts';
import { progressOf } from '../../../../kernel/call/progress.ts';
import { recordPart } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { phaseOf } from '../domain/machinefile.ts';
import type { Keyed } from './planning.ts';

// value: what an apply is asked: the rows it takes alone, whether it takes back, and its phase.
type Asked = {
    readonly only: null | string;
    readonly phase: string;
    readonly remove: string;
};

// value: the word of an apply of every row, which is the name of no item and of no key.
const every = 'whole';

// value: what the steps of a key are of: the plugins the witness of the plan was told, or the key when it was told none.
function itemsOf({ key, steps }: Keyed, witness: Witness): readonly string[] {
    const plugins = steps.flatMap((step) => witness.owner(step) ?? []);
    return steps.length > 0 && plugins.length === 0 ? [key] : plugins;
}

// value: how much of a Machinefile an apply does: the whole, or what its steps are of. An apply that takes back, or of
// another phase, is neither and says nothing.
function partOf(asked: Asked, keys: readonly Keyed[], witness: Witness): string | undefined {
    if (asked.remove === 'true' || phaseOf(asked.phase) !== 'apply') {
        return undefined;
    }
    if (asked.only === null) {
        return every;
    }
    const items = keys.flatMap((one) => itemsOf(one, witness));
    return [...new Set(items)].toSorted(byBytes).join(',');
}

// invariant: the running operation and the line of the journal say the same part, so a time is compared with its like.
export function tellPart(
    context: Context,
    asked: Asked,
    keys: readonly Keyed[],
    witness: Witness,
): void {
    const part = partOf(asked, keys, witness);
    if (part !== undefined) {
        recordPart(context, 'machinefile.apply', part);
        progressOf(context).part?.(part);
    }
}
