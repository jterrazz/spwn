import { Button, Section } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { spawnsOn } from '../../../../../application/fleet/rules.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { Foot } from '../../pages/machines/foot.tsx';
import { useActing, useFleetwide } from '../../pages/machines/reads.ts';
import type { Fleetwide } from '../../pages/machines/reads.ts';
import { rowsOf } from '../../pages/machines/rows.ts';
import type { Row } from '../../pages/machines/rows.ts';
import { FleetTable } from '../../pages/machines/table.tsx';
import type { Acts } from '../../pages/machines/table.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import { useActivity } from '../../parts/readings.ts';
import { Refusal } from '../../parts/refused.tsx';
import { usePage } from '../../shell/context.tsx';
import { Btn } from '../../shell/controls.tsx';
import { Allocation } from '../../shell/insights.tsx';
import type { TabModule } from '../../shell/modules.ts';

import sheet from '../../pages/machines/machines.css?inline';

// value: what a device has left for a machine, as last measured: its memory, then its disk.
function useSpace(id: string): string | undefined {
    const { cpu, free } = useActivity(id);
    const disk = cpu?.disk?.free;
    const parts = [
        ...(free === undefined ? [] : [`${gb(free)} of memory`]),
        ...(disk === undefined ? [] : [`${gb(disk)} of disk`]),
    ];
    return parts.length === 0 ? undefined : `${parts.join(' and ')} free`;
}

function SpawnHere({ press }: { readonly press: () => void }): ReactElement {
    return (
        <Button icon={<Icon name="plus" />} press={press} small>
            Spawn here
        </Button>
    );
}

// value: what the tab says while it has no machine to draw: they are not read yet, or none runs here.
function Vacant({
    space,
    unread,
    verb,
}: {
    readonly space: string | undefined;
    readonly unread: boolean;
    readonly verb: ReactElement | undefined;
}): ReactElement {
    const { announce } = usePage();
    const docs = () => {
        announce('The docs open in your browser');
    };
    return unread ? (
        <EmptyState
            command={`${program} machines list`}
            docs={docs}
            sentence="Its machines are not read yet."
        />
    ) : (
        <EmptyState
            docs={docs}
            sentence={`No machine runs here yet.${space === undefined ? '' : ` There is room for one: ${space}.`}`}
            verb={verb}
        />
    );
}

function Guests({
    acts,
    checked,
    machine,
    rows,
    seen,
}: Pick<Fleetwide, 'checked' | 'seen'> & {
    readonly acts: Acts;
    readonly machine: string;
    readonly rows: readonly Row[];
}): ReactElement {
    return (
        <>
            <div className="guest-capacity">
                <Allocation
                    capacity={seen.usage(machine, 'memory')?.max}
                    device={seen.devices.find((one) => one.id === machine)}
                    operations={seen.operations}
                />
            </div>
            <FleetTable acts={acts} drawn={{ kids: false, quiet: false }} rows={rows} />
            <Foot checked={checked} now={seen.now} rows={rows} />
        </>
    );
}

// value: a device's Machines tab: its machines drawn as the Machines page draws a card, without the device's own row
// value: and without a checkbox; Spawn here while the device answers.
function Machines({ machine }: { readonly machine: string }): ReactElement {
    const { open } = usePage();
    const { checked, seen, view } = useFleetwide();
    const { act, refused } = useActing(view);
    const overlays = useOverlays();
    const space = useSpace(machine);
    const rows = useMemo(
        () => rowsOf(seen).filter((row) => !row.head && row.device === machine),
        [seen, machine],
    );
    const device = seen.devices.find((one) => one.id === machine);
    const reachable = device !== undefined && spawnsOn(device);
    const unread = device !== undefined && isUnserved(device.machines);
    const acts: Acts = {
        act: (verb) => {
            act(verb.call);
        },
        open: (row) => {
            open({ machine: row.id, page: 'machine', tab: 'overview' });
        },
    };
    const spawn = (
        <SpawnHere
            press={() => {
                overlays.spawn({ on: machine });
            }}
        />
    );
    return (
        <>
            <style href="window-machines" precedence="default">
                {sheet}
            </style>
            <Section
                action={
                    <>
                        {reachable && rows.length > 0 && spawn}
                        <Btn i="stack" to="machines">
                            All machines
                        </Btn>
                    </>
                }
                title={device ? `Guests on ${device.name}` : 'Guests'}
            >
                <Refusal refused={refused} />
                {unread || rows.length === 0 ? (
                    <Vacant space={space} unread={unread} verb={reachable ? spawn : undefined} />
                ) : (
                    <Guests
                        acts={acts}
                        checked={checked}
                        machine={machine}
                        rows={rows}
                        seen={seen}
                    />
                )}
            </Section>
        </>
    );
}

export const module: TabModule = {
    Tab: Machines,
    applies: (machine) => machine.device,
    id: 'machines',
    kind: 'core',
};
