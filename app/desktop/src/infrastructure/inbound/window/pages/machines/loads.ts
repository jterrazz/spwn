import type { Device, Machine, Series } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { diskIn, figureOf, overloadNeeded } from '../../parts/activity.ts';
import { cpuOf, diskOf, gauge, MEMORY_HIGH } from './load.ts';
import type { Load } from './load.ts';
import type { Seen } from './seen.ts';

const loadOf = (seen: Seen, id: string) =>
    cpuOf(seen.usage(id, 'cpu'), overloadNeeded(seen.needs ?? [], id));

const heldOf = (series: Series | undefined, total: number | undefined): Load['memory'] => {
    const held = figureOf(series);
    return gauge(held?.value, total, MEMORY_HIGH, held?.at);
};

const storedOf = (series: Series | undefined, place: Device | Machine): Load['disk'] => {
    const disk = diskIn(series);
    return diskOf(disk?.total ?? place.disk, disk?.free ?? place.diskFree, disk?.at);
};

// value: the memory of a device: what its machines leave of it where the device says, or its own measure.
function memoryIn(seen: Seen, device: Device, live: Series | undefined): Load['memory'] {
    const free = freeMemory(device, seen.operations);
    const memory = servedOf(device.memory) ?? live?.max;
    return free === undefined || memory === undefined
        ? heldOf(live, memory)
        : gauge(memory - free, memory, MEMORY_HIGH);
}

export function deviceLoad(seen: Seen, device: Device, on: boolean): Load {
    const live = seen.usage(device.id, 'memory');
    return {
        cpu: on ? loadOf(seen, device.id) : undefined,
        disk: storedOf(live, device),
        memory: on ? memoryIn(seen, device, live) : undefined,
    };
}

export function guestLoad(seen: Seen, machine: Machine, live: boolean): Load {
    return {
        cpu: live ? loadOf(seen, machine.id) : undefined,
        disk: storedOf(seen.usage(machine.id, 'cpu'), machine),
        memory: live
            ? heldOf(seen.usage(machine.id, 'memory'), servedOf(machine.memory))
            : undefined,
    };
}

// value: the figures of a Mac that is away, and of a machine on it.
export const UNKNOWN: Load = { cpu: undefined, disk: undefined, memory: undefined };
