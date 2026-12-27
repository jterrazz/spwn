import { useMemo } from 'react';

import type { Fleet } from '../../../../application/fleet/gateway.ts';
import type {
    Device,
    Extension,
    Image,
    Leftover,
    LibraryEntry,
    Machine,
    MachineMachinefile,
    Need,
    Operation,
    Rules,
} from '../../../../application/fleet/model.ts';
import { isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import type { Follow, Read, Served } from '../../../../application/fleet/read.ts';
import { heldBy } from '../../../../application/fleet/rules.ts';
import { needsNamed } from '../../../../application/fleet/said.ts';
import type { View } from '../../../../application/fleet/viewed.ts';
import { useRead } from '../shell/context.tsx';

// value: what the overlays read of the fleet: the View every act is said from, the needs, and the upkeep time, each
// value: as last read; `rules` is undefined while the rules are not read or not served, and `lacks` says that the
// value: machines or the Library are not read yet, or could not be.
export type Around = {
    readonly lacks?: 'late' | 'unread';
    readonly source?: Fleet['source'];
    readonly needs: readonly Need[];
    readonly rules?: Rules;
    readonly view: View;
};

function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

function served<T>(read: Read<Served<T>>): T | undefined {
    const value = valueOf(read);
    return value === undefined || isUnserved(value) ? undefined : value;
}

type Heard = {
    readonly devices: Read<readonly Device[]>;
    readonly extensions: Read<readonly Extension[]>;
    readonly images: Read<readonly Image[]>;
    readonly leftovers: Read<Served<readonly Leftover[]>>;
    readonly library: Read<readonly LibraryEntry[]>;
    readonly machinefile?: Read<MachineMachinefile>;
    readonly needs: Read<readonly Need[]>;
    readonly operations: Read<readonly Operation[]>;
    readonly rules: Read<Served<Rules>>;
};

function machinefilesOf(read: Read<MachineMachinefile> | undefined): Partial<View> {
    const machinefile = read === undefined ? undefined : valueOf(read);
    return machinefile === undefined
        ? {}
        : { machinefiles: { [machinefile.machine]: machinefile } };
}

function lacking(...reads: readonly Read<unknown>[]): Pick<Around, 'lacks'> {
    const kinds = new Set(reads.map((one) => one.kind));
    return kinds.has('waiting')
        ? { lacks: 'late' }
        : kinds.has('unread')
          ? { lacks: 'unread' }
          : {};
}

// invariant: a read not answered yet adds nothing to the View, so an act is said from what is known and no more. The
// invariant: Machinefile read is the open machine's, filed under the machine it names.
export function aroundOf(heard: Heard, now: number, usual: View['usual']): Around {
    const [extensions, images, leftovers, rules] = [
        valueOf(heard.extensions),
        valueOf(heard.images),
        valueOf(heard.leftovers),
        served(heard.rules),
    ];
    const view: View = {
        devices: valueOf(heard.devices) ?? [],
        library: valueOf(heard.library) ?? [],
        now,
        operations: valueOf(heard.operations) ?? [],
        ...(extensions === undefined ? {} : { extensions }),
        ...(images === undefined ? {} : { images }),
        ...(leftovers === undefined ? {} : { leftovers }),
        ...machinefilesOf(heard.machinefile),
        ...(rules === undefined ? {} : { rules }),
        ...(usual === undefined ? {} : { usual }),
    };
    return {
        ...lacking(heard.devices, heard.library),
        needs: needsNamed(valueOf(heard.needs) ?? [], view.library),
        ...(rules === undefined ? {} : { rules }),
        view,
    };
}

// value: a read that never answers, for when no machine is open.
const UNREAD: Follow<MachineMachinefile> = () => () => undefined;

// invariant: the Library is asked again each time `asked` grows: a spawn opened while it is not read asks for it, so
// invariant: a read that failed before the engine answered is not the sheet's last word.
export function useAround(fleet: Fleet, clock: () => number, open?: string, asked = 0): Around {
    const devices = useRead(fleet.devices);
    const ready =
        devices.kind === 'read' && open !== undefined && fleet.canReview?.(open) !== false;
    const opened = useMemo(() => (ready ? fleet.machinefile(open) : UNREAD), [fleet, open, ready]);
    const machinefile = useRead(opened);
    const extensions = useRead(fleet.extensions);
    const images = useRead(fleet.images);
    const leftovers = useRead(fleet.leftovers);
    const library = useRead(fleet.library, asked);
    const needs = useRead(fleet.needs);
    const operations = useRead(fleet.operations);
    const rules = useRead(fleet.rules);
    return useMemo(
        () => ({
            source: fleet.source,
            ...aroundOf(
                {
                    devices,
                    extensions,
                    images,
                    leftovers,
                    library,
                    machinefile,
                    needs,
                    operations,
                    rules,
                },
                clock(),
                fleet.usual,
            ),
        }),
        [
            devices,
            extensions,
            images,
            leftovers,
            library,
            machinefile,
            needs,
            operations,
            rules,
            clock,
            fleet,
        ],
    );
}

// value: every machine of every device whose machines are served, with its device.
export function machinesOf(
    view: View,
): readonly { readonly device: Device; readonly machine: Machine }[] {
    return view.devices.flatMap((device) =>
        (servedOf(device.machines) ?? []).map((machine) => ({ device, machine })),
    );
}

export const runningOn = (view: View, id: string): Operation | undefined =>
    heldBy(view.operations, id);
