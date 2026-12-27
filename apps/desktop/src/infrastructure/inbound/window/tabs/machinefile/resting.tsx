import type { ReactElement, ReactNode } from 'react';

import type { Device, MachineMachinefile } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { Worded } from '../../parts/worded.tsx';
import { usePage } from '../../shell/context.tsx';
import { useNamed } from '../../shell/named.ts';
import type { Seen } from './seen.ts';
import { restingUpdates } from './updates.ts';

export function NoFile({ machine }: { readonly machine: string }): ReactElement {
    const { open } = usePage();
    const named = useNamed();
    return (
        <section className="unchecked">
            <h2>{named(machine)} follows no Machinefile.</h2>
            <p className="t2">A Machinefile describes what to install and check.</p>
            <button
                className="btn"
                onClick={() => {
                    open({ page: 'library', query: {} });
                }}
                type="button"
            >
                Browse Machinefiles
            </button>
        </section>
    );
}

// value: a machine that is not running, whose Machinefile was never read here: nothing is asked of it.
export function Resting({ name }: { readonly name: string }): ReactElement {
    return (
        <section className="unchecked">
            <h2>{name} is not running.</h2>
            <p className="t2">Start it to see what it holds.</p>
        </section>
    );
}

export function restingOf(devices: readonly Device[], machine: string): string | undefined {
    const found = devices
        .flatMap((one) => servedOf(one.machines) ?? [])
        .find((one) => one.id === machine);
    return found === undefined || found.power === 'running' ? undefined : found.name;
}

// invariant: what is said of a machine at rest was read before, so nothing there is asked again.
export const restedOf = (seen: Seen): Seen => ({
    ...restingUpdates(seen),
    checkNow: { label: 'Check now', off: true },
});

// value: the file by its name while it is read again, and what that waits for or why it failed.
export function Reading({ file }: { readonly file: Read<MachineMachinefile> }): ReactNode {
    if (file.kind !== 'read' || !file.refresh) {
        return null;
    }
    const { refresh } = file;
    const says = refresh.kind === 'unread' ? refresh.said : refresh.acting;
    return (
        <>
            <p className="t2">{servedOf(file.value.file)}</p>
            {says === undefined ? null : (
                <p className="t3" role="status">
                    <Worded said={says} />
                </p>
            )}
        </>
    );
}
