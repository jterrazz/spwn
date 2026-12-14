import { resolveLevel } from '../../../../../application/fleet/levels.ts';
import type { Resolved } from '../../../../../application/fleet/levels.ts';
import type { Call, Device, Extension, Levels } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { plural } from '../../../../../application/fleet/said.ts';

// value: one place an extension may hold a value: a device, or a machine of a device.
export type Spot = {
    readonly device: string;
    readonly id: string;
    readonly isDevice: boolean;
    readonly name: string;
};

// value: one row of an extension's levels: All machines, a device, or a machine, its depth, its value or what it
// value: inherits, and whether the extension applies there at all.
export type TreeRow = {
    readonly applies: boolean;
    readonly depth: 0 | 1 | 2;
    readonly icon: 'cube' | 'globe' | 'host';
    readonly level: string;
    readonly name: string;
    readonly set: boolean;
    readonly value: string;
};

const DEVICE = 'device:';

export function spotsOf(devices: readonly Device[]): readonly Spot[] {
    return devices.flatMap((device) => [
        { device: device.id, id: device.id, isDevice: true, name: device.name },
        ...(servedOf(device.machines) ?? []).map((machine) => ({
            device: device.id,
            id: machine.id,
            isDevice: false,
            name: machine.name,
        })),
    ]);
}

export function spotOf(devices: readonly Device[], id: string): Spot | undefined {
    return spotsOf(devices).find((one) => one.id === id);
}

const nameOf = (devices: readonly Device[], id: string): string => spotOf(devices, id)?.name ?? id;

const deviceOnlyOf = (extension: Extension): boolean => servedOf(extension.deviceOnly) ?? false;

const appliesTo = (extension: Extension, spot: Spot): boolean =>
    !deviceOnlyOf(extension) || spot.isDevice;

export function valueAt(levels: Levels, level: string): string | undefined {
    const value =
        level === 'all'
            ? levels.all
            : level.startsWith(DEVICE)
              ? levels.devices[level.slice(DEVICE.length)]
              : levels.machines[level];
    return value === '' ? undefined : value;
}

export function resolvedAt(extension: Extension, spot: Spot): Resolved | undefined {
    const levels = servedOf(extension.levels);
    return levels === undefined ? undefined : resolveLevel(levels, spot, deviceOnlyOf(extension));
}

export function levelName(level: string, devices: readonly Device[], deviceOnly: boolean): string {
    if (level === 'all') {
        return 'All machines';
    }
    if (level.startsWith(DEVICE)) {
        const name = nameOf(devices, level.slice(DEVICE.length));
        return deviceOnly ? name : `${name} and its machines`;
    }
    return `${nameOf(devices, level)} only`;
}

export function originOf(resolved: Resolved, devices: readonly Device[]): string {
    if (resolved.from === 'all') {
        return 'from All machines';
    }
    return resolved.from === 'here'
        ? 'changed here'
        : `from ${nameOf(devices, resolved.level.slice(DEVICE.length))}`;
}

// value: where a place's own value sits: its device level for an extension of devices alone.
export function ownLevel(spot: Spot, deviceOnly: boolean): string {
    return spot.isDevice && deviceOnly ? `${DEVICE}${spot.id}` : spot.id;
}

function scopeOf(level: string, devices: readonly Device[]): readonly Spot[] {
    const spots = spotsOf(devices);
    if (level === 'all') {
        return spots;
    }
    if (level.startsWith(DEVICE)) {
        const device = level.slice(DEVICE.length);
        return spots.filter((one) => one.device === device);
    }
    return spots.filter((one) => one.id === level);
}

// invariant: a value set at a level reaches every place under it where the extension applies, except the places
// whose own nearer level holds a value of its own.
export function reachOf(
    extension: Extension,
    level: string,
    devices: readonly Device[],
): {
    readonly all: readonly string[];
    readonly get: readonly string[];
    readonly keep: readonly string[];
} {
    const all = scopeOf(level, devices).filter((one) => appliesTo(extension, one));
    const keep = all.filter((one) => {
        const resolved = resolvedAt(extension, one);
        if (resolved === undefined) {
            return false;
        }
        const at = resolved.chain.findIndex((link) => link.level === level);
        return at !== -1 && resolved.winner > at;
    });
    return {
        all: all.map((one) => one.id),
        get: all.filter((one) => !keep.includes(one)).map((one) => one.id),
        keep: keep.map((one) => one.id),
    };
}

// value: the value a level falls back to: the nearest level above it that holds one.
export function aboveOf(
    extension: Extension,
    level: string,
    devices: readonly Device[],
): string | undefined {
    const levels = servedOf(extension.levels);
    if (levels === undefined || level === 'all') {
        return undefined;
    }
    if (level.startsWith(DEVICE)) {
        return valueAt(levels, 'all');
    }
    const spot = spotOf(devices, level);
    const resolved = spot === undefined ? undefined : resolvedAt(extension, spot);
    if (resolved === undefined) {
        return undefined;
    }
    const at = resolved.chain.findIndex((link) => link.level === level);
    return resolved.chain
        .slice(0, Math.max(0, at))
        .findLast((link) => link.value !== undefined && link.value !== '')?.value;
}

// value: who a level is, as the edit sheet's verb says it: All machines, a device and its machines, one machine.
export function targetOf(extension: Extension, level: string, devices: readonly Device[]): string {
    if (level === 'all') {
        return 'All machines';
    }
    if (level.startsWith(DEVICE)) {
        const name = nameOf(devices, level.slice(DEVICE.length));
        const machines = reachOf(extension, level, devices).all.length - 1;
        return deviceOnlyOf(extension) || machines === 0
            ? name
            : `${name} and its ${plural(machines, 'machine')}`;
    }
    return level;
}

const forOf = (level: string): string =>
    level.startsWith(DEVICE) ? level.slice(DEVICE.length) : level;

export function setCall(extension: string, level: string, value: string): Call {
    return {
        inputs: {
            for: forOf(level),
            name: extension,
            value,
            ...(level.startsWith(DEVICE) ? { with: 'machines' } : {}),
        },
        name: 'settings.set',
    };
}

export function unsetCall(extension: string, level: string): Call {
    return {
        inputs: {
            for: forOf(level),
            name: extension,
            ...(level.startsWith(DEVICE) ? { with: 'machines' } : {}),
        },
        name: 'settings.unset',
    };
}

function allRow(levels: Levels): TreeRow {
    const all = valueAt(levels, 'all');
    return {
        applies: true,
        depth: 0,
        icon: 'globe',
        level: 'all',
        name: 'All machines',
        set: all !== undefined,
        value: all ?? 'Not set',
    };
}

function inheritedOf(extension: Extension, devices: readonly Device[], spot: Spot): string {
    const resolved = resolvedAt(extension, spot);
    return resolved === undefined
        ? 'Not set'
        : `${resolved.value} · ${originOf(resolved, devices).replace('changed here', '')}`;
}

function ownOf(levels: Levels, level: string, spot: Spot): string | undefined {
    const own = valueAt(levels, level);
    if (own !== undefined || !spot.isDevice) {
        return own;
    }
    const alone = valueAt(levels, spot.id);
    return alone === undefined ? undefined : `${alone} · ${spot.name} only`;
}

function rowOf(
    extension: Extension,
    levels: Levels,
    devices: readonly Device[],
    spot: Spot,
): TreeRow {
    const level = spot.isDevice ? `${DEVICE}${spot.id}` : spot.id;
    const shape = spot.isDevice
        ? ({ depth: 1, icon: 'host', level, name: spot.name } as const)
        : ({ depth: 2, icon: 'cube', level, name: spot.name } as const);
    if (!appliesTo(extension, spot)) {
        return { ...shape, applies: false, set: false, value: 'Does not apply' };
    }
    const own = ownOf(levels, level, spot);
    return own === undefined
        ? { ...shape, applies: true, set: false, value: inheritedOf(extension, devices, spot) }
        : { ...shape, applies: true, set: true, value: own };
}

// invariant: an extension's tree is All machines, then each device and its machines; an extension whose levels are not
// served has no tree.
export function treeOf(extension: Extension, devices: readonly Device[]): readonly TreeRow[] {
    const levels = servedOf(extension.levels);
    if (levels === undefined) {
        return [];
    }
    return [
        allRow(levels),
        ...spotsOf(devices).map((spot) => rowOf(extension, levels, devices, spot)),
    ];
}
