import { Button, Section } from '@spwn/components/graphite';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import { isUnserved } from '../../../../../application/fleet/read.ts';
import { useActing, useFleetwide } from '../../pages/machines/reads.ts';
import { rowsOf } from '../../pages/machines/rows.ts';
import { FleetTable } from '../../pages/machines/table.tsx';
import type { Acts } from '../../pages/machines/table.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { Icon } from '../../parts/icons.tsx';
import type { TabModule } from '../../shell/modules.ts';
import { useAnnounce, useNavigation } from '../../shell/navigation.tsx';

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
    const { open } = useNavigation();
    const announce = useAnnounce();
    const { seen, view } = useFleetwide();
    const { act } = useActing(view);
    const rows = useMemo(
        () => rowsOf(seen).filter((row) => !row.head && row.device === machine),
        [seen, machine],
    );
    const device = seen.devices.find((one) => one.id === machine);
    const reachable = device?.reach === 'ok';
    const unread = device !== undefined && isUnserved(device.machines);
    const acts: Acts = {
        act: (verb) => {
            void act(verb.call);
        },
        open: (row) => {
            open({ machine: row.id, page: 'machine', tab: 'overview' });
        },
    };
    const spawn = (
        <SpawnHere
            press={() => {
                void act({ inputs: { on: machine }, name: 'machines.create' });
            }}
        />
    );
    return (
        <>
            <style href="graphite-machines" precedence="default">
                {sheet}
            </style>
            <Section action={reachable ? spawn : undefined} title="Its machines">
                {unread ? (
                    <EmptyState
                        command={`spwn machines list --on ${machine}`}
                        docs={() => {
                            announce('The docs open in your browser');
                        }}
                        sentence="Its machines are not read yet."
                    />
                ) : rows.length === 0 ? (
                    <EmptyState
                        command={`spwn spawn --on ${machine}`}
                        docs={() => {
                            announce('The docs open in your browser');
                        }}
                        sentence="No machine runs here yet."
                        verb={spawn}
                    />
                ) : (
                    <FleetTable acts={acts} drawn={{ kids: false, quiet: false }} rows={rows} />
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
