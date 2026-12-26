import { program } from '@spwn/core/extension/display';
import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type {
    Device,
    MachineChecks,
    MachineMachinefile,
} from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Follow, Served } from '../../../../../application/fleet/read.ts';
import { askedBy, heldBy } from '../../../../../application/fleet/rules.ts';
import { needsNamed } from '../../../../../application/fleet/said.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { useNow } from '../../parts/aged.ts';
import { Cut } from '../../parts/dated.tsx';
import { EmptyState } from '../../parts/empty.tsx';
import { identified } from '../../parts/readings.ts';
import { Refusal } from '../../parts/refused.tsx';
import { Bones } from '../../parts/wait.tsx';
import { Worded } from '../../parts/worded.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { ExtensionTab } from '../../tabs/extensions/extension.tsx';
import { differOf, plannedOf } from '../../tabs/machinefile/picked.ts';
import { Picking, usePicks } from '../../tabs/machinefile/picks.tsx';
import { useActing, valueOf } from './acting.ts';
import { Bar } from './bar.tsx';
import { OperationCard } from './card.tsx';
import { Head } from './head.tsx';
import { failingOf, runningOn, seatOf, stateOf } from './machine.ts';
import { OverviewOf } from './overview.tsx';
import { keptFrom, tabItemsOf } from './tabs.ts';

import sheet from './machine.css?inline';

function Gone(): ReactElement {
    const { announce, open } = usePage();
    return (
        <>
            <header className="ph">
                <div style={{ flex: 1, minWidth: 0 }}>
                    <h1>This machine is gone</h1>
                    <p>
                        <Cut />
                    </p>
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

// invariant: a Machinefile is read for the open machine alone, never polled. An engine's plan is what says that a
// invariant: machine differs, so its page asks it. The fixture says it by its checks, and is asked once they differ.
function useMachinefiles(machine: string, asks: boolean): View['machinefiles'] {
    const { fleet } = usePage();
    const listed = useMemo(
        () => (asks ? fleet.machinefile(machine) : UNASKED),
        [fleet, machine, asks],
    );
    const read = useRead(listed);
    return useMemo(
        () => (asks && read.kind === 'read' ? { [machine]: read.value } : undefined),
        [asks, machine, read],
    );
}

// value: what a place differs by: its live Machinefile and plan from an engine, its checks from the fixture. A device
// value: has no Apply in its header, so its page asks nothing.
function useFile(
    machine: string,
    device: boolean,
    health: Served<readonly MachineChecks[]> | undefined,
) {
    const { fleet } = usePage();
    const real = fleet.source === 'engine';
    const opened = !device && fleet.canReview?.(machine) !== false;
    const differs = differOf(health, machine, {}).count > 0;
    const machinefiles = useMachinefiles(machine, real ? opened : differs);
    const file = real ? machinefiles?.[machine] : undefined;
    const live = servedOf(file?.checks)?.filter((one) => one.state === 'fail').length;
    return {
        failing: live ?? failingOf(health, machine),
        machinefiles,
        planned: real ? plannedOf(file) : undefined,
    };
}

// value: what a machine's page reads beside its devices, and how it acts from them.
function useAround(devices: readonly Device[], machine: string) {
    const { clock, fleet } = usePage();
    const operations = valueOf(useRead(fleet.operations)) ?? [];
    const health = valueOf(useRead(fleet.health));
    const extensions = valueOf(useRead(fleet.extensions)) ?? [];
    const library = valueOf(useRead(fleet.library)) ?? [];
    const needs = needsNamed(valueOf(useRead(fleet.needs)) ?? [], library, health);
    const device = devices.some((one) => one.id === machine);
    const { failing, machinefiles, planned } = useFile(machine, device, health);
    // invariant: read so that an act can say how long it usually takes. Nothing here draws it.
    useRead(fleet.journal);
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
    const asks = askedBy(needs, machine, failingOf(health, machine) > 0);
    return {
        acting,
        asks,
        extensions,
        failing,
        health,
        library,
        needs,
        operations,
        planned,
        refused,
    };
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

function useSeat(devices: readonly Device[], machine: string) {
    const { fleet } = usePage();
    const info = useRead(fleet.device);
    const now = useNow();
    return seatOf(
        devices.map((one) => identified(one, info, now)),
        machine,
    );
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
    const seat = useSeat(devices, machine);
    if (seat === undefined) {
        return <Gone />;
    }
    const [operation, running] = [heldBy(operations, machine), runningOn(operations, machine)];
    const items = tabItemsOf(tabs, seat, extensions, around.failing);
    const item = items.find((one) => one.id === tab);
    const listed = item !== undefined && item.id !== 'overview';
    const kept = item === undefined ? keptFrom(tabs, seat, extensions, tab) : undefined;
    return (
        <>
            <div className="headwrap">
                <Head
                    acting={acting}
                    asks={around.asks}
                    differ={around.planned ?? differOf(health, machine, chosen(machine))}
                    library={library}
                    operation={operation}
                    seat={seat}
                    state={stateOf(seat, operation)}
                />
                <Bar
                    items={items}
                    machine={machine}
                    open={listed || kept !== undefined ? tab : 'overview'}
                />
            </div>
            <Refusal refused={around.refused} />
            {running && <OperationCard acting={acting} clock={clock} operation={running} />}
            {listed ? (
                <Shown generic={item.extension} machine={machine} tab={tab} />
            ) : kept === undefined ? (
                <OverviewOf
                    acting={acting}
                    extensions={extensions}
                    fleet={fleet}
                    needs={needs}
                    operations={operations}
                    seat={seat}
                />
            ) : (
                <p className="empty">{kept}</p>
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
                <p className="t3">
                    <Worded said={devices.said} />
                </p>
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
