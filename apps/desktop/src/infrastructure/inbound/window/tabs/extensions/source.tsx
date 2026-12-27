import { useInsertionEffect, useMemo } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, Device, Extension, Operation } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';
import type { Refuse } from '../../parts/refused.tsx';
import { usePerform } from '../../parts/review.ts';
import { usePage, useRead } from '../../shell/context.tsx';

import sheet from './extensions.css?inline';

export function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: where the devices and the extensions stand together: both read, one never read with the engine's sentence,
// value: or one not answered yet.
export type Standing =
    | { readonly kind: 'read' }
    | { readonly kind: 'unread'; readonly said: string }
    | { readonly kind: 'waiting' };

// invariant: a read that could not be read wins over one that waits, so a page says why rather than drawing bones.
function standingOf(reads: readonly Read<unknown>[]): Standing {
    for (const one of reads) {
        if (one.kind === 'unread') {
            return { kind: 'unread', said: one.said };
        }
    }
    return reads.some((one) => one.kind === 'waiting') ? { kind: 'waiting' } : { kind: 'read' };
}

// value: what the extensions' pages read of the fleet: its devices, its extensions, its operations, where those
// value: reads stand, and how an act is asked, then run.
export type Held = {
    readonly begin: Begin;
    readonly devices: readonly Device[] | undefined;
    readonly extensions: readonly Extension[] | undefined;
    readonly fleet: Fleet;
    readonly operations: readonly Operation[];
    readonly run: (call: Call) => void;
    readonly standing: Standing;
};

// invariant: every act of these pages goes through Ask, said from the fleet last read and from the plan of the act when
// invariant: the engine says one; it runs only on an answer, and only when its call has a line.
export function useHeld(refuse?: Refuse): Held {
    const page = usePage();
    const { begin, clock, fleet } = page;
    const devicesRead = useRead(fleet.devices);
    const extensionsRead = useRead(fleet.extensions);
    const operationsRead = useRead(fleet.operations);
    const view = useMemo(
        () => ({
            get current() {
                return {
                    view: {
                        devices: valueOf(devicesRead) ?? [],
                        extensions: valueOf(extensionsRead) ?? [],
                        library: [],
                        now: clock(),
                        operations: valueOf(operationsRead) ?? [],
                        usual: fleet.usual,
                    },
                };
            },
        }),
        [clock, devicesRead, extensionsRead, fleet, operationsRead],
    );
    const run = usePerform(page, view, refuse);
    return useMemo(
        () => ({
            begin,
            devices: valueOf(devicesRead),
            extensions: valueOf(extensionsRead),
            fleet,
            operations: valueOf(operationsRead) ?? [],
            run,
            standing: standingOf([devicesRead, extensionsRead]),
        }),
        [begin, devicesRead, extensionsRead, fleet, operationsRead, run],
    );
}

// invariant: the sheet of these pages is put in the document's head once, never in the page column, whose text the
// measure compares with the demo's.
export function useSheet(): void {
    useInsertionEffect(() => {
        if (document.head.querySelector('style[data-sheet="extensions"]') === null) {
            const style = document.createElement('style');
            style.dataset.sheet = 'extensions';
            style.textContent = sheet;
            document.head.append(style);
        }
    }, []);
}
