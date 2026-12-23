import type { Device, Machine } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { latest, overloadNeeded } from '../../parts/activity.ts';
import { cpuOf, diskOf, gauge, MEMORY_HIGH } from './load.ts';
import type { Load } from './load.ts';
import type { Seen } from './seen.ts';

const loadOf = (seen: Seen, id: string) =>
    cpuOf(seen.usage(id, 'cpu'), overloadNeeded(seen.needs ?? [], id));

export function deviceLoad(seen: Seen, device: Device, on: boolean): Load {
    const free = freeMemory(device, seen.operations);
    const live = seen.usage(device.id, 'memory');
    const memory = servedOf(device.memory) ?? live?.max;
    const disk = live?.disk;
    return {
        cpu: on ? loadOf(seen, device.id) : undefined,
        disk: diskOf(disk?.total ?? device.disk, disk?.free ?? device.diskFree),
        memory: on
            ? gauge(
                  free === undefined || memory === undefined ? latest(live) : memory - free,
                  memory,
                  MEMORY_HIGH,
              )
            : undefined,
    };
}

export function guestLoad(seen: Seen, machine: Machine, live: boolean): Load {
    const disk = seen.usage(machine.id, 'cpu')?.disk;
    return {
        cpu: live ? loadOf(seen, machine.id) : undefined,
        disk: diskOf(disk?.total ?? machine.disk, disk?.free ?? machine.diskFree),
        memory: live
            ? gauge(latest(seen.usage(machine.id, 'memory')), servedOf(machine.memory), MEMORY_HIGH)
            : undefined,
    };
}

// value: the figures of a Mac that is away, and of a machine on it.
export const UNKNOWN: Load = { cpu: undefined, disk: undefined, memory: undefined };
