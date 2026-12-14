import { useInsertionEffect, useMemo } from 'react';

import type { Ask } from '../../../../../application/fleet/acts.ts';
import { actOf } from '../../../../../application/fleet/acts.ts';
import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call, Device, Extension, Operation } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';
import { usePage, useRead } from '../../shell/context.tsx';

import sheet from './extensions.css?inline';

export function valueOf<T>(read: Read<T>): T | undefined {
    return read.kind === 'read' ? read.value : undefined;
}

// value: what the extensions' pages read of the fleet: its devices, its extensions, its operations, and how an act
// value: is asked, then run.
export type Held = {
    readonly begin: Begin;
    readonly devices: readonly Device[] | undefined;
    readonly extensions: readonly Extension[] | undefined;
    readonly fleet: Fleet;
    readonly operations: readonly Operation[];
    readonly run: (call: Call) => void;
};

type Asking = {
    readonly ask: Ask;
    readonly call: Call;
    readonly clock: () => number;
    readonly fleet: Fleet;
    readonly held: Held;
    readonly say: (said: string) => void;
};

async function asked({ ask, call, clock, fleet, held, say }: Asking): Promise<void> {
    const act = actOf(
        call,
        {
            devices: held.devices ?? [],
            extensions: held.extensions ?? [],
            library: [],
            now: clock(),
            operations: held.operations,
            usual: fleet.usual,
        },
        fleet.built,
    );
    const answer = await ask(act);
    if (answer === undefined || !('line' in act.command)) {
        return;
    }
    const ran = await fleet.run(call, answer);
    say(ran.said);
}

// invariant: every act of these pages goes through Ask, said from the fleet last read; it runs only on an answer, and
// only when its call has a line.
export function useHeld(): Held {
    const { announce: say, ask, begin, clock, fleet } = usePage();
    const devices = valueOf(useRead(fleet.devices));
    const extensions = valueOf(useRead(fleet.extensions));
    const operations = valueOf(useRead(fleet.operations)) ?? [];
    return useMemo(() => {
        const held: Held = {
            begin,
            devices,
            extensions,
            fleet,
            operations,
            run: (call) => {
                begin(async () => {
                    await asked({ ask, call, clock, fleet, held, say });
                });
            },
        };
        return held;
    }, [devices, extensions, fleet, operations, ask, begin, clock, say]);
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
