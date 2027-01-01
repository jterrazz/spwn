import { useMemo } from 'react';

import type { Fleet, Folder, Unlisted } from '../../../../../application/fleet/gateway.ts';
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
import { useRead } from '../../shell/context.tsx';

export const valueOf = <T>(read: Read<T>): T | undefined =>
    read.kind === 'read' ? read.value : undefined;

// value: a source that names no shared source it could not read.
const NONE: Follow<readonly Unlisted[]> = () => () => undefined;

// value: what the Library reads, each as its source answered it.
export type Heard = {
    readonly devices: Read<readonly Device[]>;
    readonly folders: Read<readonly Folder[]>;
    readonly health: Read<Served<readonly MachineChecks[]>>;
    readonly images: Read<readonly Image[]>;
    readonly library: Read<readonly LibraryEntry[]>;
    readonly needs: Read<readonly Need[]>;
    readonly operations: Read<readonly Operation[]>;
    readonly unlisted: Read<readonly Unlisted[]>;
};

export function useHeard(fleet: Fleet, asked = 0) {
    const devices = useRead(fleet.devices);
    const folders = useRead(fleet.folders);
    const health = useRead(fleet.health);
    const images = useRead(fleet.images, asked);
    const library = useRead(fleet.library);
    const needs = useRead(fleet.needs);
    const operations = useRead(fleet.operations);
    const unlisted = useRead(fleet.unlisted ?? NONE);
    return useMemo(
        () => ({ devices, folders, health, images, library, needs, operations, unlisted }),
        [devices, folders, health, images, library, needs, operations, unlisted],
    );
}

// value: the checks of every machine as last read, none when the source serves them not.
export const checksOf = (heard: Heard): readonly MachineChecks[] => {
    const health = valueOf(heard.health);
    return health === undefined ? [] : (servedOf(health) ?? []);
};

// invariant: an act is said from the fleet as it was last read and the source's usual times alone.
export function viewOf(heard: Heard, fleet: Fleet, now: number): View {
    const [folders, images] = [valueOf(heard.folders), valueOf(heard.images)];
    return {
        devices: valueOf(heard.devices) ?? [],
        ...(folders === undefined ? {} : { folders }),
        ...(images === undefined ? {} : { images }),
        library: valueOf(heard.library) ?? [],
        now,
        operations: valueOf(heard.operations) ?? [],
        usual: fleet.usual,
    };
}
