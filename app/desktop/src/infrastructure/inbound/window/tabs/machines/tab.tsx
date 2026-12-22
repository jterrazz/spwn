import { Button, Section } from '@spwn/components/graphite';
import { program } from '@spwn/core/extension/display';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { useOverlays } from '../../overlays/overlaid.tsx';
import { useActing, useFleetwide } from '../../pages/machines/reads.ts';
import { rowsOf } from '../../pages/machines/rows.ts';
import { FleetTable } from '../../pages/machines/table.tsx';
import type { Acts } from '../../pages/machines/table.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import { usePage } from '../../shell/context.tsx';
import type { TabModule } from '../../shell/modules.ts';

import sheet from '../../pages/machines/machines.css?inline';

function SpawnHere({ press }: { readonly press: () => void }): ReactElement {
    return (
        <Button icon={<Icon name="plus" />} press={press} small>
            Spawn here
        </Button>
    );
}

// value: a device's Machines tab: its machines drawn as the Machines page draws a card, without the device's own row
// value: and without a checkbox; Spawn here while the device answers.
function Machines({ machine }: { readonly machine: string }): ReactElement {
    const { announce, open } = usePage();
    const { checked, seen, view } = useFleetwide();
    const { act } = useActing(view);
    const overlays = useOverlays();
    const rows = useMemo(
        () => rowsOf(seen).filter((row) => !row.head && row.device === machine),
        [seen, machine],
    );
    const device = seen.devices.find((one) => one.id === machine);
    const reachable = device?.reach === 'ok';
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
            <Section action={reachable ? spawn : undefined} title="Its machines">
                {unread ? (
                    <EmptyState
                        command={`${program} machines list --on ${machine}`}
                        docs={() => {
                            announce('The docs open in your browser');
                        }}
                        sentence="Its machines are not read yet."
                    />
                ) : rows.length === 0 ? (
                    <EmptyState
                        command={`${program} spawn --on ${machine}`}
                        docs={() => {
                            announce('The docs open in your browser');
                        }}
                        sentence="No machine runs here yet."
                        verb={spawn}
                    />
                ) : (
                    <>
                        <FleetTable acts={acts} drawn={{ kids: false, quiet: false }} rows={rows} />
                        {checked === undefined ? null : <p className="mono t3 aged">{checked}</p>}
                    </>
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
