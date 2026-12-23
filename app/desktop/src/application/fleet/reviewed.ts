import { actOf } from './acts.ts';
import type { Act } from './acts.ts';
import { needOf, PLANNED } from './commands.ts';
import type { Fleet, Marked } from './gateway.ts';
import type { Call, MachineMachinefile, Plan } from './model.ts';
import type { Attempt } from './read.ts';
import { UNSERVED } from './read.ts';
import { list, seatName, text } from './viewed.ts';
import type { View } from './viewed.ts';

// value: the input an act names its machine by.
const SEAT: Readonly<Record<string, string>> = {
    'servers.enable': 'machine',
    'storage.free': 'device',
};

// invariant: an act that destroys, moves or frees shows its plan; one that is undone by its own button folds it, one
// invariant: press away. Its call carries the mark of that plan.
function foretold(asked: Act, view: View, { mark, steps: plan }: Marked): Act {
    const shown = { mark, name: asked.typed ?? '' };
    const act = { ...asked, call: { ...asked.call, shown } };
    const id = text(act.call, SEAT[act.call.name] ?? 'on');
    const name = seatName(view, id);
    const steps = plan.map((step) =>
        step.replaceAll(/(?<![\w.-])(?:This Mac|[\w.-]*\w)/gu, (word) =>
            word === id ? name : word,
        ),
    );
    const plain = act.typed === undefined && act.call.name !== 'storage.free';
    return plain
        ? { ...act, exact: steps }
        : { ...act, consequences: steps.map((step) => ({ text: step })) };
}

export async function reviewed(
    call: Call,
    view: View,
    fleet: Pick<Fleet, 'built' | 'plan' | 'preview'>,
    attempt?: Attempt,
): Promise<Act | undefined> {
    const { plan, preview } = fleet;
    if (plan !== undefined && PLANNED.has(call.name) && needOf(call) === '') {
        const act = actOf(call, view, fleet.built);
        return 'waits' in act.command ? act : foretold(act, view, await plan(act.call, attempt));
    }
    if (
        call.name !== 'machinefile.apply' ||
        preview === undefined ||
        Object.keys(call.inputs).length !== 1 ||
        call.inputs.machines === undefined
    ) {
        return actOf(call, view, fleet.built);
    }
    const plans = new Map<string, Plan>();
    for (const machine of list(call, 'machines')) {
        plans.set(machine, await preview(machine, undefined, false, attempt));
        if (attempt?.signal.aborted === true) {
            return undefined;
        }
    }
    return reviewedPlans(plans, view, fleet);
}

export function reviewedPlans(
    plans: ReadonlyMap<string, Plan>,
    view: View,
    fleet: Pick<Fleet, 'built'>,
): Act | undefined {
    const machines: string[] = [];
    const machinefiles: Record<string, MachineMachinefile> = {};
    for (const [machine, plan] of plans) {
        if (plan.steps.length === 0) {
            continue;
        }
        machines.push(machine);
        machinefiles[machine] = {
            machine,
            plan,
            checks: UNSERVED,
            drift: UNSERVED,
            extras: UNSERVED,
            file: UNSERVED,
            matches: UNSERVED,
            source: UNSERVED,
        };
    }
    if (machines.length === 0) {
        return undefined;
    }
    return actOf(
        { name: 'machinefile.apply', inputs: { machines } },
        { ...view, machinefiles },
        fleet.built,
    );
}
