import type { Device, LibraryEntry } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { spawnOf } from './held.ts';
import type { Spawn } from './spawning.ts';
import { fitOf, freeOn, hereIn, imageOf, isHere, spawnable } from './spawning.ts';

// value: picking another Machinefile clears the name, unless the sheet was opened for that name, and moves to the device it fits on when it does not fit here.
export function picked(view: View, spawn: Spawn, device: Device, machinefile: string): Spawn {
    const entry = spawnable(view).find((one) => one.id === machinefile);
    const memory = entry === undefined ? undefined : servedOf(entry.memory);
    const free = freeOn(view, device);
    const fit = entry === undefined ? undefined : fitOf(view, entry);
    const short = memory !== undefined && free !== undefined && free < memory * spawn.count;
    const moved = short && fit?.fits === true ? fit.device : spawn.device;
    const kept = spawn.carried === true ? spawn.name : '';
    return { ...spawn, device: moved, machinefile, name: kept, options: undefined };
}

// value: an image that proves to be on this Mac, while the one proposed is not and nobody chose yet.
function betterOf(view: View, { proposed }: Spawn, entry: LibraryEntry | undefined) {
    const here = entry !== undefined && isHere(view, imageOf(entry));
    return proposed === true && !here ? hereIn(view)?.id : undefined;
}

// value: the spawn the sheet draws: the one opened, its Machinefile and its device picked again when the Library or
// value: the devices were not read as it opened, or when an image proves to be on this Mac and nobody chose yet.
export function pickedOf(view: View, spawn: Spawn): Spawn {
    if (spawn.batch !== undefined) {
        return spawn;
    }
    const entry = spawnable(view).find((one) => one.id === spawn.machinefile);
    const better = betterOf(view, spawn, entry);
    const machinefile = better ?? spawn.machinefile;
    const known = entry !== undefined && view.devices.some((one) => one.id === spawn.device);
    if (known && better === undefined) {
        return spawn;
    }
    const opened = spawnOf(
        { view },
        {
            ...(machinefile === '' ? {} : { machinefile }),
            ...(machinefile === '' && spawn.carried === true ? { name: spawn.name } : {}),
            ...(spawn.device === '' ? {} : { on: spawn.device }),
        },
    );
    return opened.machinefile === spawn.machinefile && opened.device === spawn.device
        ? spawn
        : { ...spawn, device: opened.device, machinefile: opened.machinefile };
}
