import { unavailable } from '../../../../../application/fleet/commands.ts';
import { resolveLevel } from '../../../../../application/fleet/levels.ts';
import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type {
    Call,
    Check,
    Device,
    Extension,
    Need,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Joined, Origin, Verb } from './seen.ts';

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

export type Row = Check & {
    readonly extension?: { readonly id: string; readonly resolved: Resolved };
    readonly value: string;
};

export function joined(
    check: Check,
    extensions: readonly Extension[],
    place: Placed,
    machine: string,
): Row {
    const extension = extensions.find((one) => one.id === check.id);
    const levels = extension === undefined ? undefined : servedOf(extension.levels);
    const resolved =
        extension === undefined || levels === undefined
            ? undefined
            : resolveLevel(
                  levels,
                  { device: place.device.id, id: machine, isDevice: place.isDevice },
                  servedOf(extension.deviceOnly) ?? false,
              );
    if (extension === undefined || resolved === undefined) {
        return { ...check, value: check.want };
    }
    return {
        ...check,
        extension: { id: extension.id, resolved },
        have: check.state === 'fail' ? check.have : resolved.value,
        value: resolved.value,
        want: resolved.value,
    };
}

export function originOf(row: Row, place: Placed): Origin {
    const resolved = row.extension?.resolved;
    if (row.extension === undefined || resolved === undefined) {
        return { glyph: 'file', label: 'From its Machinefile' };
    }
    const label =
        resolved.from === 'all'
            ? 'From All machines'
            : resolved.from === 'device'
              ? `From ${place.device.name}`
              : 'Changed here';
    return {
        extension: row.extension.id,
        glyph: resolved.from === 'here' ? 'pen' : 'stack',
        label,
    };
}

const levelFor = (level: string): string => level.replace(/^device:/u, '');

// invariant: a value changed here offers to fall back to the nearest level above that holds one, or to be removed when
// none does; any other offers to be changed for this machine (a device's own level for an extension of devices).
function extensionVerb(row: Row, place: Placed, machine: string): undefined | Verb {
    const { extension } = row;
    if (extension === undefined) {
        return undefined;
    }
    const { resolved } = extension;
    if (resolved.from === 'here') {
        const above = resolved.chain
            .slice(0, resolved.winner)
            .findLastIndex((one) => one.value !== undefined && one.value !== '');
        const label =
            above === -1
                ? 'Remove this value…'
                : above === 0
                  ? "Use All machines' value"
                  : `Use ${place.device.name}'s value`;
        return {
            call: {
                inputs: { for: levelFor(resolved.level), name: extension.id },
                name: 'settings.unset',
            },
            hover: true,
            kind: 'act',
            label,
        };
    }
    return {
        extension: extension.id,
        kind: 'edit',
        label: 'Change for this machine…',
        level: place.isDevice ? `device:${machine}` : machine,
    };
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
function fixOf(row: Row, joinedIn: Joined): Verb {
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

export function rowVerb(row: Row, place: Placed, joinedIn: Joined): undefined | Verb {
    if (row.extension !== undefined) {
        return extensionVerb(row, place, joinedIn.machine);
    }
    if (row.state !== 'fail' || row.app !== undefined) {
        return undefined;
    }
    return row.area === 'Programs' ? { kind: 'pick', name: row.name } : fixOf(row, joinedIn);
}
