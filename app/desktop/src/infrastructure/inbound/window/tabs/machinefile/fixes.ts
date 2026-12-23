import { unavailable } from '../../../../../application/fleet/commands.ts';
import type { Call, Check, Device, Need } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Joined, Verb } from './seen.ts';

export type Placed = {
    readonly device: Device;
    readonly isDevice: boolean;
    readonly machinefile: string | undefined;
};

export function placedOf(devices: readonly Device[], machine: string): Placed | undefined {
    for (const device of devices) {
        if (device.id === machine) {
            return { device, isDevice: true, machinefile: servedOf(device.machinefile) };
        }
        const found = (servedOf(device.machines) ?? []).find((one) => one.id === machine);
        if (found !== undefined) {
            return { device, isDevice: false, machinefile: servedOf(found.machinefile) };
        }
    }
    return undefined;
}

function freeOf(needs: readonly Need[], device: string): Call {
    const met = needs.find(
        (one) =>
            one.machine === device &&
            one.resolution.kind === 'act' &&
            one.resolution.call.name === 'storage.free',
    )?.resolution;
    return met?.kind === 'act'
        ? met.call
        : { inputs: { device, leftovers: 'yes' }, name: 'storage.free' };
}

const act = (label: string, call: Call): Verb => ({ call, hover: false, kind: 'act', label });

// value: how a failing setting is met: the place to fix it, or the verb Spwn runs (demo v9, p-machine.js `resVerb`).
function fixOf(row: Check, joinedIn: Joined): Verb {
    const { machine, needs } = joinedIn;
    if ('where' in row.fix) {
        return {
            kind: 'place',
            where: row.fix.where,
            ...(row.fix.tab === undefined ? {} : { route: `machine/${machine}/${row.fix.tab}` }),
        };
    }
    switch (row.fix.verb) {
        case 'Free space': {
            return act('Free space…', freeOf(needs, machine));
        }
        case 'Rebuild': {
            return { kind: 'unavailable', label: 'Rebuild…', reason: unavailable };
        }
        case 'Sign in': {
            const account = row.fix.account ?? row.id.replace(/^acct:/u, '');
            return act('Sign in…', { inputs: { account, on: machine }, name: 'accounts.sign-in' });
        }
        default: {
            return act('Apply…', { inputs: { machines: [machine] }, name: 'machinefile.apply' });
        }
    }
}

export function rowVerb(row: Check, joinedIn: Joined): undefined | Verb {
    if (row.state !== 'fail' || row.app !== undefined) {
        return undefined;
    }
    return row.area === 'Programs' ? { kind: 'pick', name: row.name } : fixOf(row, joinedIn);
}
