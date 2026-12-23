import type { Device, Machine } from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { THIS_DEVICE } from './listed.ts';
import type { Listed, Shown } from './listed.ts';

const unmeasured = {
    address: UNSERVED,
    cpu: UNSERVED,
    diskFree: UNSERVED,
    machinefile: UNSERVED,
    purpose: UNSERVED,
    system: UNSERVED,
    up: UNSERVED,
    user: UNSERVED,
};

// value: what a deletion reads of a machine: a disk left behind, and whether Spwn made it.
function deletionOf(listed: Listed, shown: Shown | undefined): Pick<Machine, 'leftover' | 'proof'> {
    const left = listed.ephemeral === true && listed.state === 'stopped';
    return {
        ...(left && shown?.leftover ? { leftover: shown.leftover } : {}),
        ...(shown?.proof === undefined ? {} : { proof: shown.proof }),
    };
}

function machineOf(listed: Listed, device: string, shown: Shown | undefined): Machine {
    const memory = shown?.memory;
    return {
        ...unmeasured,
        agent: UNSERVED,
        colour: UNSERVED,
        cpus: shown?.cpus ?? UNSERVED,
        device,
        disk: listed.disk ?? UNSERVED,
        id: listed.id,
        ip: UNSERVED,
        ...deletionOf(listed, shown),
        life: listed.ephemeral === true ? 'temporary' : 'kept',
        memory: memory === undefined ? UNSERVED : memory / 1024,
        name: listed.name,
        power: listed.state,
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

export type Rows = readonly (readonly string[])[];

export function peersIn([paired = [], linked = []]: Rows): readonly Device[] {
    return [
        ...paired.map((name) => ({
            ...deviceOf(`paired:${name}`, name, false, UNSERVED),
            linked: false,
        })),
        ...linked.map((name) => ({
            ...deviceOf(`linked:${name}`, name, false, UNSERVED),
            linked: true,
        })),
    ];
}

// invariant: only this device carries local machines. Peer rows have no machine list.
export function devicesOf(
    fleet: readonly Listed[],
    shown: ReadonlyMap<string, Shown>,
    remote: Rows | undefined,
): readonly Device[] {
    const here = fleet.find((one) => one.kind === THIS_DEVICE);
    const id = here?.id ?? THIS_DEVICE;
    const machines = fleet
        .filter((one) => one !== here)
        .map((one) => machineOf(one, id, shown.get(one.id)));
    return [
        deviceOf(id, here?.title ?? here?.name ?? 'This device', true, machines),
        ...(remote ? peersIn(remote) : []),
    ];
}
