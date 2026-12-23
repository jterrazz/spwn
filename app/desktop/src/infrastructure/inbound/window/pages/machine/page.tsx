import { program } from '@spwn/core/extension/display';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Device, MachineMachinefile } from '../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import { askedBy } from '../../../../../application/fleet/rules.ts';
import { needsNamed } from '../../../../../application/fleet/said.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useNow } from '../../parts/aged.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { identified } from '../../parts/readings.ts';
import { Refusal } from '../../parts/refused.tsx';
import { Bones } from '../../parts/wait.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { ExtensionTab } from '../../tabs/extensions/extension.tsx';
import { differOf } from '../../tabs/machinefile/picked.ts';
import { Picking, usePicks } from '../../tabs/machinefile/picks.tsx';
import { useActing, valueOf } from './acting.ts';
import { Bar } from './bar.tsx';
import { OperationCard } from './card.tsx';
import { Head } from './head.tsx';
import { failingOf, runningOn, seatOf, stateOf } from './machine.ts';
import { OverviewOf } from './overview.tsx';
import { tabItemsOf } from './tabs.ts';

import sheet from './machine.css?inline';

function Gone(): ReactElement {
    const { announce, open } = usePage();
    return (
        <>
            <header className="ph">
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h1>This machine is gone</h1>
                </div>
            </header>
            <EmptyState
                command={`${program} journal`}
                docs={() => {
                    announce('The docs open in your browser');
                }}
                sentence="It was deleted. Its journal lines stay."
                verb={
                    <button
                        className="btn sm"
                        onClick={() => {
                            open({ page: 'machines', query: {} });
                        }}
                        type="button"
                    >
                        All machines
                    </button>
                }
            />
        </>
    );
}

// value: a Machinefile nobody asks: the read of a machine whose programs do not differ, which waits and asks nothing.
const UNASKED: Follow<MachineMachinefile> = (heard) => {
    heard({ kind: 'waiting' });
    return () => undefined;
};

// invariant: the machine's Machinefile is read by its page only while its header offers Apply, so that the
// invariant: confirmation says the programs it changes (machinefile.list is slow: asked once, when the programs
// invariant: differ, never polled, and never for a machine whose checks pass).
function useMachinefiles(machine: string, differs: boolean): View['machinefiles'] {
    const { fleet } = usePage();
    const listed = useMemo(
        () => (differs ? fleet.machinefile(machine) : UNASKED),
        [fleet, machine, differs],
    );
    const read = useRead(listed);
    return useMemo(
        () => (differs && read.kind === 'read' ? { [machine]: read.value } : undefined),
        [differs, machine, read],
    );
}

// value: what a machine's page reads beside its devices, and how it acts from them.
function useAround(devices: readonly Device[], machine: string) {
    const { clock, fleet } = usePage();
    const operations = valueOf(useRead(fleet.operations)) ?? [];
    const health = valueOf(useRead(fleet.health));
    const extensions = valueOf(useRead(fleet.extensions)) ?? [];
    const library = valueOf(useRead(fleet.library)) ?? [];
    const needs = needsNamed(valueOf(useRead(fleet.needs)) ?? [], library);
    const machinefiles = useMachinefiles(machine, differOf(health, machine, {}).count > 0);
    const now = clock();
    const view = useMemo<View>(
        () => ({
            devices,
            extensions,
            library,
            ...(machinefiles === undefined ? {} : { machinefiles }),
            now,
            operations,
            usual: fleet.usual,
        }),
        [devices, extensions, library, machinefiles, now, operations, fleet],
    );
    const { acting, refused } = useActing(view, machine);
    const failing = failingOf(health, machine);
    const asks = askedBy(needs, machine, failing > 0);
    return { acting, asks, extensions, failing, health, library, needs, operations, refused };
}

// value: a listed tab: its own module's, or the generic one of an extension the fleet serves with no module.
function Shown({
    generic,
    machine,
    tab,
}: {
    readonly generic: boolean;
    readonly machine: string;
    readonly tab: string;
}): null | ReactElement {
    const { tabs } = usePage();
    const drawn = tabs.find((one) => one.id === tab);
    if (drawn !== undefined) {
        return <drawn.Tab machine={machine} />;
    }
    return generic ? <ExtensionTab id={tab} machine={machine} /> : null;
}

function Placed({
    devices,
    machine,
    tab,
}: {
    readonly devices: readonly Device[];
    readonly machine: string;
    readonly tab: string;
}): ReactElement {
    const { clock, fleet, tabs } = usePage();
    const { chosen } = usePicks();
    const around = useAround(devices, machine);
    const { acting, extensions, health, library, needs, operations } = around;
    const info = useRead(fleet.device);
    const now = useNow();
    const seat = seatOf(
        devices.map((one) => identified(one, info, now)),
        machine,
    );
    if (seat === undefined) {
        return <Gone />;
    }
    const operation = runningOn(operations, machine);
    const items = tabItemsOf(tabs, seat, extensions, around.failing);
    const item = items.find((one) => one.id === tab);
    const listed = item !== undefined && item.id !== 'overview';
    return (
        <>
            <div className="headwrap">
                <Head
                    acting={acting}
                    asks={around.asks}
                    differ={differOf(health, machine, chosen(machine))}
                    library={library}
                    operation={operation}
                    seat={seat}
                    state={stateOf(seat, operation)}
                />
                <Bar items={items} machine={machine} open={listed ? tab : 'overview'} />
            </div>
            <Refusal refused={around.refused} />
            {operation && <OperationCard acting={acting} clock={clock} operation={operation} />}
            {listed ? (
                <Shown generic={item.extension} machine={machine} tab={tab} />
            ) : (
                <OverviewOf
                    acting={acting}
                    extensions={extensions}
                    fleet={fleet}
                    needs={needs}
                    operations={operations}
                    seat={seat}
                />
            )}
        </>
    );
}

// invariant: a machine's page waits for its fleet's first answer before it says the machine is gone, so a first launch
// draws no false "gone" while the devices are read.
function MachinePage({ route }: { readonly route: Route }): null | ReactElement {
    const { fleet } = usePage();
    const devices = useRead(fleet.devices);
    if (route.page !== 'machine' || devices.kind === 'waiting') {
        return <>{<Bones />}</>;
    }
    return (
        <>
            <style href="window-machine" precedence="page">
                {sheet}
            </style>
            {devices.kind === 'unread' ? (
                <p className="t3">{devices.said}</p>
            ) : (
                <Picking>
                    <Placed
                        devices={devices.value}
                        key={route.machine}
                        machine={route.machine}
                        tab={route.tab}
                    />
                </Picking>
            )}
        </>
    );
}

export const module: PageModule = { Page: MachinePage, routes: ['machine'] };
