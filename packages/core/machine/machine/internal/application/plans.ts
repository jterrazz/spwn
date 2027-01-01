import type { Plan } from '../../../../kernel/call/call.ts';
import { calledBy } from '../../../../kernel/call/caller.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Standing } from '../../contract/documents.ts';
import { strange, unproved } from '../../contract/guests.ts';
import { waits } from '../../contract/inputs.ts';
import type {
    CleanupInput,
    CreateInput,
    EditInput,
    MachineInput,
    NameInput,
} from '../../contract/inputs.ts';
import { doubtful } from '../domain/doubt.ts';
import { deletable } from '../domain/machine.ts';
import type { Machine } from '../domain/machine.ts';
import { whole } from '../domain/made.ts';
import { knownBy } from './known.ts';
import { leaving } from './leaving.ts';
import type { Machines } from './machines.ts';
import { hosting } from './shown.ts';
import { candidate } from './starting.ts';
import type { Starting } from './starting.ts';

export async function creation(
    machines: Machines,
    context: Context,
    input: CreateInput,
): Promise<Plan> {
    const order = await machines.order(context, input);
    const plan = machines.host.previewCreate
        ? await hosting(order.name, machines.host.previewCreate(context, order))
        : {
              id: order.id,
              steps: [`Clone ${order.image} as ${order.id}`],
              writes: [`machine.machines/${order.id}`],
          };
    if (input.from === '') {
        return { steps: plan.steps, writes: plan.writes };
    }
    const { id } = plan;
    return {
        steps: [...plan.steps, `Follow ${input.from} on ${id}`],
        writes: [...plan.writes, `machinefile.follows/${id}`],
    };
}

// value: a start foretold: refused without room, or, for one that waits, its wait said first.
export async function starting(
    machines: Machines,
    context: Context,
    input: Starting,
): Promise<Plan> {
    const { lacks, machine } = await candidate(context, machines, input);
    const { id, name } = machine;
    if (lacks !== undefined && !waits(input)) {
        throw lacks;
    }
    const { steps, writes } = machines.host.previewStart
        ? await hosting(name, machines.host.previewStart(context, id))
        : { steps: [`Start ${titled(machine)}`], writes: [recordOf(machine)] };
    return {
        steps: lacks === undefined ? steps : [`Wait for room: ${lacks.subject}`, ...steps],
        writes,
    };
}

function titled({ id, name }: Machine): string {
    return `${name} (${id})`;
}

function recordOf({ id }: Machine): string {
    return `machine.machines/${id}`;
}

function removal(machine: Machine): string {
    return `Delete ${titled(machine)}, its disk and everything on it, and forget what Spwn kept about it`;
}

// value: what a delete takes away: the record, and the guest of a machine that was made whole.
function removed(machine: Machine): readonly string[] {
    return machine.state === 'not-made'
        ? [recordOf(machine)]
        : [recordOf(machine), `vms/vms/${machine.id}`];
}

// value: whether a machine's guest is proved to be the one Spwn made; one never made whole has none to prove.
async function proved(machines: Machines, context: Context, machine: Machine): Promise<Standing> {
    const { host } = machines;
    if (machine.state === 'not-made' || host.proof === undefined) {
        return 'proved';
    }
    const { proof } = await hosting(machine.name, host.proof(context, machine));
    return proof;
}

// invariant: before a person is asked the name, what the deletion would refuse is refused, a guest nothing proves by the
// very question the deletion asks and its mark, so they are asked once and know what they answer. One already gone has no
// guest to doubt: its name alone is asked.
export async function judged(
    machines: Machines,
    context: Context,
    input: NameInput,
): Promise<void> {
    const { left, machine } = await leaving(machines, context, input.name);
    if (left !== undefined) {
        return;
    }
    deletable(machine);
    const { host } = machines;
    if (machine.state === 'not-made' || host.proof === undefined) {
        return;
    }
    const { doubt, proof } = await hosting(machine.name, host.proof(context, machine));
    if (proof === 'other') {
        throw strange.of(machine.name);
    }
    if (doubt !== undefined) {
        throw unproved.asking(doubtful(machine.name, machine.disk ?? 0), doubt);
    }
}

// invariant: a deletion foretold is refused where the deletion is: a machine that is not there, one that runs, or one
// whose guest is another. A guest nothing proves is asked about first, and the plan says so; a machine, which has no
// person to ask, is refused it, and reads in the plan the mark it deletes by.
export async function deletion(
    machines: Machines,
    context: Context,
    input: NameInput,
): Promise<Plan> {
    const { left, machine } = await leaving(machines, context, input.name);
    if (left !== undefined) {
        const why =
            left === 'gone'
                ? 'whose machine is already gone'
                : 'as no machine of that name is found any more';
        const step = `Forget ${titled(machine)}, ${why}`;
        return { steps: [step], writes: [recordOf(machine)] };
    }
    deletable(machine);
    const proof = await proved(machines, context, machine);
    if (proof === 'other') {
        throw strange.of(machine.name);
    }
    const asked = calledBy(context) !== undefined;
    if (asked && proof !== 'proved') {
        throw unproved.of(machine.name);
    }
    const known = asked ? await knownBy(machines, context, machine.id) : undefined;
    const seen = known?.seen ?? '';
    const asks = `Ask a person its name first: Spwn cannot tell whether it made the guest of ${titled(machine)}`;
    return {
        ...(seen === '' ? {} : { seen }),
        steps: [...(proof === 'proved' ? [] : [asks]), removal(machine)],
        writes: removed(machine),
    };
}

// value: what a cleanup would delete, then what it would leave, because nothing proves its guest or because it runs, one
// step each.
export async function cleaning(
    machines: Machines,
    context: Context,
    input: CleanupInput,
): Promise<Plan> {
    const [fleet, chosen] = await machines.cleaning(context, input);
    const deleted: Machine[] = [];
    const doubted: Machine[] = [];
    for (const one of fleet.filter(({ id }) => chosen.deleted.includes(id))) {
        const proof = await proved(machines, context, one);
        (proof === 'proved' ? deleted : doubted).push(one);
    }
    const running = fleet.filter((one) => chosen.running.includes(one.id));
    return {
        steps: [
            ...deleted.map(removal),
            ...doubted.map(
                (one) => `Leave ${titled(one)}, whose guest may not be the one Spwn made`,
            ),
            ...running.map((one) => `Leave ${titled(one)}, which runs`),
        ],
        writes: deleted.flatMap(removed),
    };
}

function halted(machine: Machine): string {
    return `Stop ${titled(machine)}, its disk kept; what runs on it and was not saved is lost`;
}

// value: what a stop does: the guest, and in its record the word that its owner asks it to be stopped.
export async function stopping(
    machines: Machines,
    context: Context,
    input: MachineInput,
): Promise<Plan> {
    const machine = await machines.machine(context, input.machine);
    whole(machine);
    const resting =
        machines.host.settle === undefined
            ? `Leave ${titled(machine)} stopped`
            : `Leave ${titled(machine)} stopped, and settle what an interrupted start left on it`;
    return {
        steps: [machine.state === 'running' ? halted(machine) : resting],
        writes: [recordOf(machine)],
    };
}

// invariant: a restart foretold is refused where it is: a machine that runs keeps its room, one that does not is started
// as any other is.
export async function restarting(
    machines: Machines,
    context: Context,
    input: MachineInput,
): Promise<Plan> {
    const machine = await machines.machine(context, input.machine);
    whole(machine);
    if (machine.state !== 'running') {
        return await starting(machines, context, { name: machine.id });
    }
    const booted =
        machines.host.previewStart === undefined
            ? { steps: [`Start ${titled(machine)}`], writes: [recordOf(machine)] }
            : await hosting(machine.name, machines.host.previewStart(context, machine.id));
    return { steps: [halted(machine), ...booted.steps], writes: booted.writes };
}

// value: what an edit would change: the size a stopped machine is given, then its name.
export async function editing(
    machines: Machines,
    context: Context,
    input: EditInput,
): Promise<Plan> {
    const { machine, name, size } = await machines.editing(context, input);
    const given = [
        size.cpus === 0 ? '' : `${String(size.cpus)} CPUs`,
        size.memory === 0 ? '' : `${String(size.memory)} MiB of memory`,
        size.disk === 0 ? '' : `a disk of ${String(size.disk)} GiB`,
    ].filter((one) => one !== '');
    const steps = [
        ...(given.length === 0 ? [] : [`Give ${titled(machine)} ${given.join(', ')}`]),
        ...(name === machine.name ? [] : [`Rename ${titled(machine)} to ${name}, its id kept`]),
    ];
    return steps.length === 0
        ? { steps: [`Leave ${titled(machine)} as it is`], writes: [] }
        : { steps, writes: [recordOf(machine)] };
}
