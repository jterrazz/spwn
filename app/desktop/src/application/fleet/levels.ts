import type { Levels } from './model.ts';

// value: where a value is read from: a machine, its device, and whether the place is a device itself.
export type Place = { readonly device: string; readonly id: string; readonly isDevice: boolean };

// value: one extension resolved on one place: the winning value, where it comes from (all machines, the device, or
// value: here), the level that holds it, every level of the chain with its value, and the winner's index.
export type Resolved = {
    readonly chain: readonly { readonly level: string; readonly value: string | undefined }[];
    readonly from: 'all' | 'device' | 'here';
    readonly level: string;
    readonly value: string;
    readonly winner: number;
};

// invariant: the nearest value wins: the machine's own, then its device's, then all machines'. A device reads its
// device level as its own; a machine joins the chain when it is a machine or holds its own value. An extension of
// devices alone resolves on no machine.
export function resolveLevel(
    levels: Levels,
    place: Place,
    deviceOnly: boolean,
): Resolved | undefined {
    if (deviceOnly && !place.isDevice) {
        return undefined;
    }
    const own = levels.machines[place.id];
    const chain = [
        { level: 'all', value: levels.all },
        { level: `device:${place.device}`, value: levels.devices[place.device] },
        ...(!place.isDevice || own !== undefined ? [{ level: place.id, value: own }] : []),
    ];
    const winner = chain.findLastIndex((one) => one.value !== undefined && one.value !== '');
    const won = chain[winner];
    if (won?.value === undefined) {
        return undefined;
    }
    const here = won.level === place.id || (place.isDevice && won.level === `device:${place.id}`);
    return {
        chain,
        from: won.level === 'all' ? 'all' : here ? 'here' : 'device',
        level: won.level,
        value: won.value,
        winner,
    };
}
