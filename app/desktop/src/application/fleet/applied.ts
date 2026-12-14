import type { Call } from './model.ts';
import { servedOf } from './read.ts';
import { plural } from './said.ts';
import type { Said, View } from './viewed.ts';
import { deviceName, drawn, driftOf, extrasOf, list, placed, plain, size, text } from './viewed.ts';

const hostOf = (view: View, id: string): string =>
    deviceName(view, placed(view, id).device?.id ?? id);

// value: a stop, of one machine with its drawing, or of several, each with the memory its device gets back.
export function stopped(call: Call, view: View): Said {
    const names = list(call, 'names');
    const [only] = names;
    if (names.length === 1 && only !== undefined) {
        const body = `It shuts down cleanly. Its disk stays; ${hostOf(view, only)} gets ${size(view, only)} back while it is stopped.`;
        return plain(
            only,
            { body, title: `Stop ${only}?`, verb: 'Stop' },
            { sentence: 'Its disk stays.', usual: 2400, ...drawn(view, only, 'off') },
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
                text: `${name} · ${hostOf(view, name)} gets ${size(view, name)} back`,
            })),
            usual: 2400,
        },
    );
}

function kept(machine: string, program: string): Said {
    return plain(machine, {
        body: `${program} stays installed and leaves this list. Its Machinefile does not change.`,
        title: `Keep ${program} on ${machine}?`,
        verb: 'Keep',
    });
}

function removed(machine: string, program: string): Said {
    return plain(
        machine,
        {
            body: `${program} was installed by hand; its Machinefile does not declare it.`,
            title: `Remove ${program} from ${machine}?`,
            verb: 'Remove',
        },
        { danger: true, usual: 1500 },
    );
}

function followed(view: View, file: string): Said {
    const entry = view.library.find((one) => servedOf(one.file)?.replace(/^@spwn\//u, '') === file);
    const followers = view.devices
        .flatMap((device) => [device, ...(servedOf(device.machines) ?? [])])
        .filter((one) => entry !== undefined && servedOf(one.machinefile) === entry.id)
        .map(({ id }) => id);
    const many = plural(followers.length, 'machine');
    return plain(
        file,
        {
            body: `Bun 1.3 is installed on ${followers.join(', ')}. Nothing else changes.`,
            title: `Apply ${file} to ${many}?`,
            verb: `Apply to ${many}`,
        },
        { usual: 3000 },
    );
}

function several(view: View, machines: readonly string[]): Said {
    return plain(
        machines.join(' '),
        {
            body: 'Each is brought back to its Machinefile. What was installed by hand stays.',
            title: `Apply their Machinefile to ${plural(machines.length, 'machine')}?`,
            verb: `Apply to ${machines.length}`,
        },
        {
            consequences: machines.map((one) => {
                const count = driftOf(view, one).length;
                return {
                    text: `${one}: ${count > 0 ? plural(count, 'change') : 'in order, nothing to change'}`,
                    tone: count > 0 ? ('warn' as const) : ('ok' as const),
                };
            }),
            usual: 5800,
        },
    );
}

function single(view: View, target: string, only: readonly string[]): Said {
    const all = driftOf(view, target);
    const chosen =
        only.length > 0 ? all.filter((program) => only.includes(program.name.toLowerCase())) : all;
    const extras = extrasOf(view, target);
    const changes = chosen.map((program) =>
        program.kind === 'Install'
            ? `${program.name} ${program.want} is installed`
            : `${program.name} is updated to ${program.want}`,
    );
    const stays = extras.length > 0 ? ` ${extras.join(', ')}, installed by hand, stays.` : '';
    const body =
        chosen.length > 0
            ? `${changes.join('; ')}.${stays}`
            : 'Spwn sets every declared setting again. Nothing else changes.';
    return plain(
        target,
        {
            body,
            title: `Apply its Machinefile to ${target}?`,
            verb: chosen.length > 0 ? `Apply ${plural(chosen.length, 'change')}` : 'Apply',
        },
        { usual: 5800 },
    );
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
        return kept(machine, keep);
    }
    if (machine !== undefined && remove !== '') {
        return removed(machine, remove);
    }
    if (file !== '') {
        return followed(view, file);
    }
    return machines.length > 1
        ? several(view, machines)
        : single(view, machine ?? '', list(call, 'only'));
}
