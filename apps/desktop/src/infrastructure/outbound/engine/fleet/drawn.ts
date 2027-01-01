import type { Device, Machine } from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import type { Coloured } from './coloured.ts';
import type { Files } from './followed.ts';
import { THIS_DEVICE } from './listed.ts';
import type { Listed, Shown } from './listed.ts';
import type { Met } from './reached.ts';

// value: what is read beside the machines and drawn once it is known.
export type Beside = { readonly files: Files; readonly met: ReadonlyMap<string, Met> };

const unmeasured = {
    address: UNSERVED,
    cpu: UNSERVED,
    diskFree: UNSERVED,
    machinefile: UNSERVED,
    purpose: UNSERVED,
    system: UNSERVED,
    up: UNSERVED,
};

// value: what a deletion reads of a machine: a disk left behind, and whether Spwn made it.
function deletionOf(listed: Listed, shown: Shown | undefined): Pick<Machine, 'leftover' | 'proof'> {
    const left = listed.ephemeral === true && listed.state === 'stopped';
    return {
        ...(left && shown?.leftover ? { leftover: shown.leftover } : {}),
        ...(shown?.proof === undefined ? {} : { proof: shown.proof }),
    };
}

function machineOf(
    listed: Listed,
    device: string,
    {
        colour,
        file,
        shown,
    }: {
        readonly colour: string | undefined;
        readonly file: string | undefined;
        readonly shown: Shown | undefined;
    },
): Machine {
    const memory = shown?.memory;
    return {
        ...unmeasured,
        agent: UNSERVED,
        colour: colour ?? UNSERVED,
        cpus: shown?.cpus ?? UNSERVED,
        device,
        disk: listed.disk ?? UNSERVED,
        id: listed.id,
        ip: UNSERVED,
        ...deletionOf(listed, shown),
        machinefile: file ?? UNSERVED,
        ...(listed.maker === undefined ? {} : { maker: listed.maker }),
        life: listed.ephemeral === true ? 'temporary' : 'kept',
        memory: memory === undefined ? UNSERVED : memory / 1024,
        name: listed.name,
        power: listed.state,
        system: listed.system ?? UNSERVED,
    };
}

function deviceOf(id: string, name: string, local: boolean, machines: Device['machines']): Device {
    return {
        ...unmeasured,
        cpus: UNSERVED,
        disk: UNSERVED,
        id,
        kept: UNSERVED,
        lastSeen: UNSERVED,
        local,
        machines,
        memory: UNSERVED,
        model: UNSERVED,
        name,
        reach: local ? 'ok' : UNSERVED,
        version: UNSERVED,
    };
}

function metOf(met: Met | undefined): Pick<Device, 'lastSeen' | 'reach' | 'version'> {
    return {
        lastSeen: met?.seen ?? UNSERVED,
        reach: met?.reach ?? UNSERVED,
        version: met?.version ?? UNSERVED,
    };
}

export type Rows = readonly (readonly string[])[];

export function peersIn([paired = [], linked = []]: Rows, met: Beside['met']): readonly Device[] {
    return [
        ...paired.map((name) => ({
            ...deviceOf(`paired:${name}`, name, false, UNSERVED),
            linked: false,
        })),
        ...linked.map((name) => ({
            ...deviceOf(`linked:${name}`, name, false, UNSERVED),
            ...metOf(met.get(name)),
            linked: true,
        })),
    ];
}

// invariant: only this device carries local machines. Peer rows have no machine list.
export function devicesOf(
    fleet: readonly Listed[],
    shown: ReadonlyMap<string, Shown>,
    remote: Rows | undefined,
    { coloured, files, met }: Beside & { readonly coloured: Coloured },
): readonly Device[] {
    const here = fleet.find((one) => one.kind === THIS_DEVICE);
    const id = here?.id ?? THIS_DEVICE;
    const guests = fleet.filter((one) => one !== here);
    const colours = coloured(guests);
    const machines = guests.map((one) =>
        machineOf(one, id, {
            colour: colours.get(one.id),
            file: files.get(one.id),
            shown: shown.get(one.id),
        }),
    );
    return [
        {
            ...deviceOf(id, here?.title ?? here?.name ?? 'This device', true, machines),
            machinefile: files.get(id) ?? UNSERVED,
        },
        ...(remote ? peersIn(remote, met) : []),
    ];
}
