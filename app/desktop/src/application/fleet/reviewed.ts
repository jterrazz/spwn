import { actOf } from './acts.ts';
import type { Act } from './acts.ts';
import { needOf, PLANNED } from './commands.ts';
import type { Fleet, Marked } from './gateway.ts';
import type { Call, MachineMachinefile, Plan } from './model.ts';
import type { Attempt } from './read.ts';
import { UNSERVED } from './read.ts';
import { movedBy, titledIn, UPDATE } from './updated.ts';
import { list, seatName, text } from './viewed.ts';
import type { View } from './viewed.ts';

// value: the input an act names its machine by.
const SEAT: Readonly<Record<string, string>> = {
    'servers.enable': 'machine',
    'storage.free': 'device',
};

// invariant: an act that destroys, moves or frees shows its plan; one that is undone by its own button folds it, one
// invariant: press away, and so does an unlink, whose sentence says it. Its call carries the mark of that plan.
function foretold(asked: Act, view: View, { mark, steps: plan }: Marked): Act {
    // invariant: a question asked again gives the version the row showed too: nothing ran since.
    const { from, name: title } = asked.call.shown ?? {};
    const titled = titledIn(asked.call, view.library).map((one): readonly [string, string] => [
        one.plugin,
        one.title,
    ]);
    const shown = {
        ...(from !== undefined && { from }),
        ...(asked.call.name === UPDATE && { titles: Object.fromEntries(titled) }),
        mark,
        name: asked.typed ?? title ?? '',
    };
    const act = { ...asked, call: { ...asked.call, shown } };
    const id = text(act.call, SEAT[act.call.name] ?? 'on');
    const name = seatName(view, id);
    const steps = plan.map((step) =>
        step.replaceAll(/(?<![\w.-])(?:This Mac|[\w.-]*\w)/gu, (word) =>
            word === id ? name : word,
        ),
    );
    if (act.call.name === UPDATE) {
        const both = plan.map((raw, at) => ({ raw, said: steps[at] ?? raw }));
        return movedBy(act, both, view);
    }
    const plain =
        act.call.name === 'devices.forget' ||
        (act.typed === undefined && act.call.name !== 'storage.free');
    return plain
        ? { ...act, exact: steps }
        : { ...act, consequences: steps.map((step) => ({ text: step })) };
}

// value: an act the engine plans, with its plan as it is now; as it is when its own page refuses it or waits.
async function plannedNow(
    call: Call,
    view: View,
    { built, plan }: Pick<Fleet, 'built'> & { readonly plan: NonNullable<Fleet['plan']> },
    attempt?: Attempt,
): Promise<Act> {
    const act = actOf(call, view, built);
    if ('waits' in act.command || act.blocked) {
        return act;
    }
    const marked = await plan(act.call, attempt);
    // invariant: the host a question names and the mark that goes with its yes come of one reading.
    const said =
        marked.host === undefined ? act : actOf({ ...call, windowHost: marked.host }, view, built);
    return foretold(said, view, marked);
}

export async function reviewed(
    call: Call,
    view: View,
    fleet: Pick<Fleet, 'built' | 'plan' | 'preview'>,
    attempt?: Attempt,
): Promise<Act | undefined> {
    const { plan, preview } = fleet;
    if (plan !== undefined && PLANNED.has(call.name) && needOf(call) === '') {
        return await plannedNow(call, view, { built: fleet.built, plan }, attempt);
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
