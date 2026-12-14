import { useEffect, useMemo, useState } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type {
    Device,
    Image,
    LibraryEntry,
    MachineChecks,
    Need,
    Operation,
} from '../../../../../application/fleet/model.ts';
import type { Follow, Read, Served } from '../../../../../application/fleet/read.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';

function useFollowed<T>(follow: Follow<T>): Read<T> {
    const [read, setRead] = useState<Read<T>>({ kind: 'waiting' });
    useEffect(() => follow(setRead), [follow]);
    return read;
}

export const valueOf = <T>(read: Read<T>): T | undefined =>
    read.kind === 'read' ? read.value : undefined;

// value: what the Library reads, each as its source answered it.
export type Heard = {
    readonly devices: Read<readonly Device[]>;
    readonly health: Read<Served<readonly MachineChecks[]>>;
    readonly images: Read<readonly Image[]>;
    readonly library: Read<readonly LibraryEntry[]>;
    readonly needs: Read<readonly Need[]>;
    readonly operations: Read<readonly Operation[]>;
};

export function useHeard(fleet: Fleet): Heard {
    const devices = useFollowed(fleet.devices);
    const health = useFollowed(fleet.health);
    const images = useFollowed(fleet.images);
    const library = useFollowed(fleet.library);
    const needs = useFollowed(fleet.needs);
    const operations = useFollowed(fleet.operations);
    return useMemo(
        () => ({ devices, health, images, library, needs, operations }),
        [devices, health, images, library, needs, operations],
    );
}

// value: the checks of every machine as last read, none when the source serves them not.
export const checksOf = (heard: Heard): readonly MachineChecks[] => {
    const health = valueOf(heard.health);
    return health === undefined ? [] : (servedOf(health) ?? []);
};

// invariant: an act is said from the fleet as it was last read and the source's usual times alone.
export function viewOf(heard: Heard, fleet: Fleet, now: number): View {
    const images = valueOf(heard.images);
    return {
        devices: valueOf(heard.devices) ?? [],
        ...(images === undefined ? {} : { images }),
        library: valueOf(heard.library) ?? [],
        now,
        operations: valueOf(heard.operations) ?? [],
        usual: fleet.usual,
    };
}
