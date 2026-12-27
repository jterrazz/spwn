import type { Call, Plan } from './model.ts';
import { plainly } from './plainly.ts';
import { servedOf } from './read.ts';
import { plural } from './said.ts';
import { endsWith } from './underway.ts';
import type { Consequence, Said, View } from './viewed.ts';
import {
    changeOf,
    deviceName,
    drawn,
    driftOf,
    extrasOf,
    list,
    machineName,
    placed,
    plain,
    seatName,
    servedDrift,
    size,
    text,
} from './viewed.ts';

const hostOf = (view: View, id: string): string =>
    deviceName(view, placed(view, id).device?.id ?? id);

export function restarted(view: View, id: string): Said {
    const silent = placed(view, id).machine?.agent === 'silent';
    const body = silent
        ? 'It has stopped answering. A restart asks it to shut down, then starts it again; nothing on its disk is lost.'
        : 'It shuts down cleanly and starts again; nothing on its disk is lost.';
    const sentence = silent
        ? 'It stopped answering. Nothing on its disk is lost.'
        : 'Nothing on its disk is lost.';
    const ends = endsWith(view.operations, id);
    return plain(
        id,
        {
            body: `${body} ${ends}`.trim(),
            title: `Restart ${machineName(view, id)}?`,
            verb: 'Restart',
        },
        { sentence: `${sentence} ${ends}`.trim(), ...drawn(view, id, 'on') },
    );
}

// value: a stop, of one machine with its drawing, or of several, each with the memory its device gets back.
export function stopped(call: Call, view: View): Said {
    const names = list(call, 'names');
    const [only] = names;
    if (names.length === 1 && only !== undefined) {
        const words = { title: `Stop ${machineName(view, only)}?`, verb: 'Stop' };
        if (placed(view, only).machine?.power === 'stopped') {
            const body =
                'Spwn checks that it is stopped, so that it can start again. Its disk stays.';
            return plain(only, { ...words, body });
        }
        const body = `It shuts down cleanly. Its disk stays; ${hostOf(view, only)} gets ${size(view, only)} back while it is stopped.`;
        const ends = endsWith(view.operations, only);
        return plain(
            only,
            { ...words, body: `${body} ${ends}`.trim() },
            { sentence: `Its disk stays. ${ends}`.trim(), ...drawn(view, only, 'off') },
        );
    }
    return plain(
        names.join(' '),
        {
            body: 'Each shuts down cleanly. Their disks stay.',
            title: `Stop ${plural(names.length, 'machine')}?`,
            verb: `Stop ${names.length}`,
        },
        {
            consequences: names.map((name) => ({
                text: `${machineName(view, name)} · ${hostOf(view, name)} gets ${size(view, name)} back`,
            })),
        },
    );
}

function kept(view: View, machine: string, program: string): Said {
    return plain(machine, {
        body: `${program} stays installed and leaves this list. Its Machinefile does not change.`,
        title: `Keep ${program} on ${seatName(view, machine)}?`,
        verb: 'Keep',
    });
}

function removed(view: View, machine: string, program: string): Said {
    return plain(
        machine,
        {
            body: `${program} was installed by hand; its Machinefile does not declare it.`,
            title: `Remove ${program} from ${seatName(view, machine)}?`,
            verb: 'Remove',
        },
        { danger: true },
    );
}

// value: one machine's line in an apply to several: how many changes it takes, or that it is in order.
const line = (name: string, count: number): Consequence => ({
    text: `${name}: ${count > 0 ? plural(count, 'change') : 'in order, nothing to change'}`,
    tone: count > 0 ? 'warn' : 'ok',
});

// invariant: what a Machinefile applied to its followers changes is said from their served drift alone: one sentence
// when every follower changes the same programs, a line per follower when they differ, and a sentence that names no
// program when any drift is unserved.
function onFollowers(view: View, followers: readonly string[]): Partial<Said> & { body: string } {
    const drifts = followers.map((one) => servedDrift(view, one));
    const served = drifts.every((one) => one !== undefined) ? drifts : undefined;
    const said = served?.map((one) => one.map(changeOf).join('; ')) ?? [];
    const [first] = said;
    const names = followers.map((one) => seatName(view, one)).join(', ');
    if (served === undefined || first === undefined) {
        return {
            body: `Each is brought back to this Machinefile: ${names}. What was installed by hand stays.`,
        };
    }
    if (said.some((one) => one !== first)) {
        return {
            body: 'Each is brought back to this Machinefile. What was installed by hand stays.',
            consequences: followers.map((one, index) =>
                line(seatName(view, one), served[index]?.length ?? 0),
            ),
        };
    }
    return first === ''
        ? { body: `Spwn sets every declared setting again on ${names}. Nothing else changes.` }
        : { body: `${first} on ${names}. Nothing else changes.` };
}

// value: the machines and devices that follow a Machinefile of the Library, named by its file.
export function followersOf(view: View, file: string): readonly string[] {
    const entry = view.library.find((one) => servedOf(one.file)?.replace(/^@spwn\//u, '') === file);
    return view.devices
        .flatMap((device) => [device, ...(servedOf(device.machines) ?? [])])
        .filter((one) => entry !== undefined && servedOf(one.machinefile) === entry.id)
        .map(({ id }) => id);
}

function followed(view: View, file: string): Said {
    const followers = followersOf(view, file);
    const many = plural(followers.length, 'machine');
    const { body, ...more } = onFollowers(view, followers);
    return plain(
        file,
        { body, title: `Apply ${file} to ${many}?`, verb: `Apply to ${many}` },
        more,
    );
}

// value: one machine's steps in an apply to several, each named by its machine, or that its plan holds none.
const stepped = (name: string, steps: readonly string[]): readonly Consequence[] =>
    steps.length > 0
        ? steps.map((step) => ({ text: `${name}: ${step}` }))
        : [{ text: `${name}: its plan holds no step`, tone: 'ok' }];

// invariant: an apply to several machines says the plan of each, step by step in the engine's words, once every plan is
// invariant: in the view, since those are the plans its digests name; until then it says a count from the served
// invariant: drift, and carries no digest.
function several(view: View, machines: readonly string[]): Said {
    const plans = machines.map((one) => view.machinefiles?.[one]?.plan);
    const read = plans.every((one) => one !== undefined);
    return plain(
        machines.join(' '),
        {
            body: read
                ? 'Spwn runs these steps, and nothing else.'
                : 'Each is brought back to its Machinefile. What was installed by hand stays.',
            title: `Apply their Machinefile to ${plural(machines.length, 'machine')}?`,
            verb: `Apply to ${machines.length}`,
        },
        {
            consequences: read
                ? machines.flatMap((one, index) =>
                      stepped(seatName(view, one), plans[index]?.steps ?? []),
                  )
                : machines.map((one) => line(seatName(view, one), driftOf(view, one).length)),
        },
    );
}

// invariant: an apply whose plan the engine read says that plan and nothing else: each step in the engine's words, in
// its order, so what the owner confirms is what the digest handed to the apply names. Where they are said plainly, the
// engine's own words stay one press away.
function planned(view: View, target: string, name: string, plan: Plan): Said {
    const { steps } = plan;
    const told = plainly(plan, view.library);
    const where = placed(view, target).machine ? `inside ${name}, never on this Mac` : `on ${name}`;
    const marked =
        told?.some(({ note }) => note !== undefined) === true
            ? ` Marked steps need administrator rights ${where}.`
            : '';
    return plain(
        target,
        {
            body:
                steps.length > 0
                    ? `Spwn runs these steps, and nothing else.${marked}`
                    : 'Its plan holds no step: nothing changes.',
            title: `Apply its Machinefile to ${name}?`,
            verb: steps.length > 0 ? `Apply ${plural(steps.length, 'step')}` : 'Apply',
        },
        {
            consequences: told ?? steps.map((step) => ({ text: step })),
            ...(told === undefined
                ? {}
                : {
                      exact: steps,
                      ...(plan.holds?.file === undefined ? {} : { file: plan.holds.file }),
                  }),
        },
    );
}

function single(view: View, target: string, only: readonly string[]): Said {
    // invariant: a machine is called by the name its owner gave it. Its id only rides the call.
    const name = seatName(view, target);
    const plan = view.machinefiles?.[target]?.plan;
    if (plan !== undefined && only.length === 0) {
        return planned(view, target, name, plan);
    }
    const all = driftOf(view, target);
    const chosen =
        only.length > 0 ? all.filter((program) => only.includes(program.name.toLowerCase())) : all;
    const extras = extrasOf(view, target);
    const changes = chosen.map(changeOf);
    const stays = extras.length > 0 ? ` ${extras.join(', ')}, installed by hand, stays.` : '';
    const body =
        chosen.length > 0
            ? `${changes.join('; ')}.${stays}`
            : 'Spwn sets every declared setting again. Nothing else changes.';
    return plain(target, {
        body,
        title: `Apply its Machinefile to ${name}?`,
        verb: chosen.length > 0 ? `Apply ${plural(chosen.length, 'change')}` : 'Apply',
    });
}

// value: an apply: keeping or removing a program installed by hand, a Machinefile applied to its followers, a
// value: Machinefile applied to several machines, or to one, with the programs it changes.
export function applied(call: Call, view: View): Said {
    const machines = list(call, 'machines');
    const [machine] = machines;
    const [keep, remove, file] = [
        text(call, 'keep'),
        text(call, 'remove'),
        text(call, 'machinefile'),
    ];
    if (machine !== undefined && keep !== '') {
        return kept(view, machine, keep);
    }
    if (machine !== undefined && remove !== '') {
        return removed(view, machine, remove);
    }
    if (file !== '') {
        return followed(view, file);
    }
    return machines.length > 1
        ? several(view, machines)
        : single(view, machine ?? '', list(call, 'only'));
}

// invariant: the digest an apply is handed rides its call, and is written here alone, from the view its confirmation
// invariant: is said from: one per machine, in their order, only when the call names machines and nothing else (the
// invariant: form whose confirmation draws the plans) and every one of those plans is in that view. A digest a page
// invariant: wrote is dropped. So the plan that runs is the plan that was drawn, or the form is closed.
export function shown(call: Call, view: View): Call {
    if (call.name !== 'machinefile.apply') {
        return call;
    }
    const inputs = Object.fromEntries(
        Object.entries(call.inputs).filter(([key]) => key !== 'seen'),
    );
    const machines = list(call, 'machines');
    const digests = machines.flatMap((one) => view.machinefiles?.[one]?.plan?.digest ?? []);
    const whole = Object.keys(inputs).length === 1 && machines.length > 0;
    return {
        inputs: whole && digests.length === machines.length ? { ...inputs, seen: digests } : inputs,
        name: call.name,
    };
}
