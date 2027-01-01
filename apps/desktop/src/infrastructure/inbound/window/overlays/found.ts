import type { Machine, Need } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { machineState } from '../../../../application/fleet/rules.ts';
import { aboutOf, needLine, plural } from '../../../../application/fleet/said.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { driftOf, placed, seatName } from '../../../../application/fleet/viewed.ts';
import type { Doing } from './items.ts';
import { acting, closedRebuild, deleting, unlinkOf } from './items.ts';
import { machinesOf, runningOn } from './read.ts';
import { jobName, spawnable, targetOf } from './spawning.ts';

// value: one row of the palette: its group, its words, what it says on the right, what it does, and the machine it
// value: names when it names one.
export type Found = {
    readonly doing: Doing;
    readonly group: string;
    readonly label: string;
    readonly machine?: string;
    readonly said?: string;
};

type Row = Omit<Found, 'group'>;

// value: the pages the palette opens, in its order.
const PAGES: readonly (readonly [route: string, label: string])[] = [
    ['overview', 'Home'],
    ['machines', 'Machines'],
    ['build', 'Machinefiles'],
    ['extensions', 'Extensions'],
    ['library/gallery', 'Templates'],
    ['library/images', 'OS Images'],
    ['journal', 'Journal'],
    ['overview/health', 'Health'],
    ['overview/rules', 'Rules'],
    ['devices', 'Devices'],
    ['settings', 'Settings'],
];

// value: the most rows the palette shows.
const ROWS = 16;

function deviceActs(view: View, id: string): readonly Row[] {
    const device = view.devices.find((one) => one.id === id);
    if (device === undefined || servedOf(device.reach) === 'away') {
        return [];
    }
    const spawn: Row = { doing: { kind: 'spawn', on: id }, label: `Spawn here on ${device.name}…` };
    if (device.linked === true) {
        return [{ doing: unlinkOf(device).doing, label: `Unlink ${device.name}…` }];
    }
    return device.local
        ? [spawn]
        : [spawn, { doing: unlinkOf(device).doing, label: `Unlink ${device.name}…` }];
}

function poweredActs(key: string, { id, name }: Pick<Machine, 'id' | 'name'>): readonly Row[] {
    const start = { doing: acting('machines.start', { name: id }), label: `Start ${name}…` };
    const stop = { doing: acting('machines.stop', { names: [id] }), label: `Stop ${name}…` };
    const restart = { doing: acting('machines.restart', { name: id }), label: `Restart ${name}…` };
    const by: Readonly<Record<string, readonly Row[]>> = {
        running: [stop, restart],
        silent: [restart],
        stopped: [start],
    };
    return by[key] ?? [];
}

function machineActs(view: View, id: string): readonly Row[] {
    const { device, machine } = placed(view, id);
    if (device === undefined || machine === undefined) {
        return deviceActs(view, id);
    }
    const operation = runningOn(view, id);
    const { key } = machineState(machine, device, operation);
    if (key === 'away') {
        return [];
    }
    const drift = driftOf(view, id).length;
    const apply: readonly Row[] =
        drift > 0
            ? [
                  {
                      doing: acting('machinefile.apply', { machines: [id] }),
                      label: `Apply ${plural(drift, 'change')} to ${machine.name}…`,
                  },
              ]
            : [];
    const rename: readonly Row[] =
        device.local && operation === undefined
            ? [{ doing: { kind: 'rename', machine: id }, label: `Rename ${machine.name}…` }]
            : [];
    return [
        ...poweredActs(key, machine),
        ...apply,
        ...rename,
        { doing: closedRebuild, label: `Rebuild ${machine.name}…` },
        { doing: deleting(machine), label: `Delete ${machine.name}…` },
    ];
}

// value: the verb ⌘Enter runs on a machine's row: what its state calls for, still confirmed.
export function verbOn(view: View, id: string): Doing | undefined {
    const { device, machine } = placed(view, id);
    if (device === undefined || machine === undefined) {
        return undefined;
    }
    const { key } = machineState(machine, device, runningOn(view, id));
    return poweredActs(key, machine)[0]?.doing;
}

function needDoing(need: Need): Doing | undefined {
    const { resolution } = need;
    if (resolution.kind === 'act') {
        return { call: resolution.call, kind: 'act' };
    }
    return resolution.kind === 'go' ? { kind: 'go', route: resolution.route } : undefined;
}

function needSaid(need: Need): string | undefined {
    const { resolution } = need;
    if (resolution.kind === 'act') {
        return servedOf(resolution.verb);
    }
    return resolution.kind === 'go' ? resolution.verb : undefined;
}

function lineOf(view: View, need: Need): string {
    const names = aboutOf(need, (id) => seatName(view, id));
    return names === undefined ? need.text : needLine(names, need.text);
}

// invariant: a need is listed when the window can meet it, by an act or a page; one met in a place outside Spwn (a
// invariant: system update) is not. Its subject is the name of its machine or device.
function neededRows(view: View, needs: readonly Need[]): readonly Found[] {
    return needs.flatMap((need): Found[] => {
        const doing = needDoing(need);
        if (doing === undefined) {
            return [];
        }
        const said = needSaid(need);
        return [
            {
                doing,
                group: 'Needs you',
                label: lineOf(view, need),
                ...(said === undefined ? {} : { said }),
            },
        ];
    });
}

const pageRows = (): readonly Found[] =>
    PAGES.map(([route, label]) => ({ doing: { kind: 'go', route }, group: 'Go to', label }));

function hereRows(view: View, here: string | undefined): readonly Found[] {
    if (here === undefined) {
        return [];
    }
    const group = seatName(view, here);
    return machineActs(view, here).map((one) => ({ ...one, group }));
}

// invariant: a query finds each device as a place to go, beside its machines.
function machineRows(view: View): readonly Found[] {
    const devices = view.devices.map((device): Found => ({
        doing: { kind: 'go', route: `machine/${device.id}/overview` },
        group: 'Machines',
        label: device.name,
        said: device.local ? 'Local' : 'Device',
    }));
    const machines = machinesOf(view).map(({ device, machine }) => ({
        doing: { kind: 'go', route: `machine/${machine.id}/overview` } as const,
        group: 'Machines',
        label: machine.name,
        machine: machine.id,
        said: machineState(machine, device, runningOn(view, machine.id)).label,
    }));
    return [...devices, ...machines];
}

function actRows(view: View): readonly Found[] {
    const rows: readonly Row[] = [
        ...view.devices.flatMap((device) => [
            ...machineActs(view, device.id),
            ...(servedOf(device.machines) ?? []).flatMap((one) => machineActs(view, one.id)),
        ]),
        { doing: { kind: 'pair' }, label: 'Add a device…' },
        ...spawnable(view).map((entry): Row => ({
            doing: { kind: 'spawn', machinefile: entry.id },
            label: `Spawn a ${(servedOf(entry.shipped) === undefined ? targetOf(entry) : jobName(entry)).replace(/^A /u, '')}…`,
        })),
    ];
    return rows.map((one) => ({ ...one, group: 'Actions' }));
}

// invariant: an empty query lists the needs, then the open machine's acts, then the pages; a query lists every page,
// invariant: machine and act whose words hold each word typed; at most sixteen rows either way.
export function foundIn(
    view: View,
    needs: readonly Need[],
    query: string,
    here?: string,
): readonly Found[] {
    const words = query.toLowerCase().trim();
    if (words === '') {
        return [...neededRows(view, needs), ...hereRows(view, here), ...pageRows()].slice(0, ROWS);
    }
    const typed = words.split(/\s+/u);
    return [...pageRows(), ...machineRows(view), ...actRows(view)]
        .filter((one) => typed.every((word) => one.label.toLowerCase().includes(word)))
        .slice(0, ROWS);
}
