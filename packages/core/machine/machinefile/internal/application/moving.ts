import { stopOf, updatesOf, withDocuments } from '../../../../extension/filed.ts';
import type { Key, Prepared } from '../../../../extension/key.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { keyRefused, nightRefused } from '../../contract/modes.ts';
import { inPhase, ordered, waiting } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import type { Pin } from './chain.ts';
import { flat, noticed } from './planning.ts';
import type { Keyed, Owners } from './planning.ts';
import { digest } from './shown.ts';
import type { Marking } from './shown.ts';
import { unplanned } from './unplanned.ts';

// invariant: the digest of the update the night runs, none when it moves nothing; one that holds an admin step is
// refused, `machinefile.night-refused`, since nobody is there to give the rights.
export function nightDigest(given: {
    readonly file: string;
    readonly machine: Marking;
    readonly keys: readonly Keyed[];
    readonly pins: readonly Pin[];
}): string {
    const steps = flat(given.keys);
    if (steps.length === 0) {
        return '';
    }
    if (steps.some((one) => one.step.root())) {
        throw nightRefused.of(`${given.file} on ${given.machine.name()}`);
    }
    return digest({ file: given.file, machine: given.machine }, steps, 'update', given.pins);
}

// invariant: a key that carries out its own update (`updatesOf`) answers one plan, whose steps are the core's own copy,
// taken here, and whose act alone carries them out; one with steps and no act is refused; a plan with no step and
// nothing to say is left out, and one with notices alone is kept, so what it leaves is said.
async function carried(
    name: string,
    wanted: string,
    ask: () => Promise<Prepared>,
): Promise<Keyed | undefined> {
    let plan: Prepared;
    try {
        plan = await ask();
    } catch (error) {
        throw unplanned(name, error);
    }
    if (plan.steps.length > 0 && plan.carry === undefined) {
        throw keyRefused.of(`${name}: it answered steps and nothing that carries them out`);
    }
    if (plan.steps.length === 0 && (plan.notices ?? []).length === 0) {
        return undefined;
    }
    return {
        held: true,
        key: name,
        removes: [],
        steps: [...plan.steps],
        wanted,
        ...noticed(plan),
        ...(plan.carry === undefined ? {} : { carry: plan.carry }),
    };
}

// invariant: a key whose steps the core runs one by one moves by `Key.update`, for the document the file gives it; a
// key that moves nothing now is left out.
async function stepped(
    given: { readonly context: Context; readonly machine: Machine },
    owner: Key,
    wanted: string,
): Promise<Keyed | undefined> {
    const { update } = owner;
    if (update === undefined) {
        return undefined;
    }
    let steps: readonly Step[];
    try {
        steps = await update(given.context, given.machine, wanted);
    } catch (error) {
        throw unplanned(owner.name, error);
    }
    return steps.length > 0
        ? { held: true, key: owner.name, removes: [], steps: [...steps], wanted }
        : undefined;
}

// invariant: an update reads the file as a plan does, whole and in the same order, and asks only the owners of the
// apply part that move their items: one that carries out its own update in a context that holds every document of the
// file, any other for the document the file gives it; a key whose owner moves nothing, or moves nothing now, or
// that the rest of the file stops, is left out.
export async function moves(
    context: Context,
    machine: Machine,
    declared: Declared,
    owners: Owners,
): Promise<readonly Keyed[]> {
    const names = waiting(ordered([...declared.keys()], owners.owned), owners.waits);
    const keys: Keyed[] = [];
    for (const name of names) {
        const owner = owners.owner(name);
        const wanted = declared.get(name) ?? '';
        const own = owner === undefined ? undefined : updatesOf(owner);
        let k: Keyed | undefined;
        if (
            owner === undefined ||
            !inPhase(owner.phase, 'apply') ||
            stopOf(owner, declared) !== undefined
        ) {
            k = undefined;
        } else if (own === undefined) {
            // invariant: ordinary extension callbacks receive the whole wanted value and
            // have no installed-item boundary. Only the core record-based updater may run alone.
            k = isWithheld(context)
                ? undefined
                : await stepped({ context, machine }, owner, wanted);
        } else {
            k = await carried(
                name,
                wanted,
                async () => await own(withDocuments(context, declared), machine),
            );
        }
        if (k !== undefined) {
            keys.push(k);
        }
    }
    return keys;
}
