import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Device, Extension, Need, Operation } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import type { View } from '../../../../../application/fleet/viewed.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { EmptyState } from '../../parts/empty.tsx';
import { usePage, useRead } from '../../shell/context.tsx';
import type { PageModule } from '../../shell/modules.ts';
import { differOf } from '../../tabs/machinefile/picked.ts';
import { Picking, usePicks } from '../../tabs/machinefile/picks.tsx';
import { Overview } from '../../tabs/overview/overview.tsx';
import { widgetsOf } from '../../tabs/overview/widgets.ts';
import type { Acting } from './acting.ts';
import { useActing, valueOf } from './acting.ts';
import { Bar } from './bar.tsx';
import { OperationCard } from './card.tsx';
import { Head } from './head.tsx';
import { failingOf, idOf, runningOn, seatOf, stateOf, tabItemsOf } from './machine.ts';
import type { Seat } from './machine.ts';

import sheet from './machine.css?inline';

function seriesOf<T>(read: Read<Served<T>>): T | undefined {
    const value = valueOf(read);
    return value === undefined ? undefined : servedOf(value);
}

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
                command="spwn journal"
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

function OverviewOf({
    acting,
    extensions,
    fleet,
    needs,
    now,
    operations,
    seat,
}: {
    readonly acting: Acting;
    readonly extensions: readonly Extension[];
    readonly fleet: Fleet;
    readonly needs: readonly Need[];
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly seat: Seat;
}): ReactElement {
    const id = idOf(seat);
    const cpu = useRead(useMemo(() => fleet.usage(id, 'cpu', '1h'), [fleet, id]));
    const memory = useRead(useMemo(() => fleet.usage(id, 'memory', '1h'), [fleet, id]));
    const journal = useRead(fleet.journal);
    const state = stateOf(seat, runningOn(operations, id));
    const widgets = widgetsOf({
        cpu: seriesOf(cpu),
        extensions,
        memory: seriesOf(memory),
        needs,
        now,
        operations,
        seat,
        state,
    });
    return (
        <Overview
            acting={acting}
            journal={valueOf(journal)}
            needs={needs}
            now={now}
            operations={operations}
            place={seat}
            widgets={widgets}
        />
    );
}

// value: what a machine's page reads beside its devices, and how it acts from them.
function useAround(devices: readonly Device[]) {
    const { clock, fleet } = usePage();
    const needs = valueOf(useRead(fleet.needs)) ?? [];
    const operations = valueOf(useRead(fleet.operations)) ?? [];
    const health = valueOf(useRead(fleet.health));
    const extensions = valueOf(useRead(fleet.extensions)) ?? [];
    const library = valueOf(useRead(fleet.library)) ?? [];
    const now = clock();
    const view = useMemo<View>(
        () => ({ devices, extensions, library, now, operations, usual: fleet.usual }),
        [devices, extensions, library, now, operations, fleet],
    );
    const acting = useActing(view);
    return { acting, extensions, health, library, needs, now, operations };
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
    const { acting, extensions, health, library, needs, now, operations } = useAround(devices);
    const seat = seatOf(devices, machine);
    if (seat === undefined) {
        return <Gone />;
    }
    const operation = runningOn(operations, machine);
    const state = stateOf(seat, operation);
    const items = tabItemsOf(tabs, seat, extensions, failingOf(health, machine));
    const drawn = tabs.find((one) => one.id === tab && items.some((item) => item.id === tab));
    return (
        <>
            <div className="headwrap">
                <Head
                    acting={acting}
                    differ={differOf(health, machine, chosen(machine))}
                    library={library}
                    operation={operation}
                    seat={seat}
                    state={state}
                />
                <Bar
                    items={items}
                    machine={machine}
                    open={drawn === undefined ? 'overview' : tab}
                />
            </div>
            {operation === undefined ? null : (
                <OperationCard acting={acting} clock={clock} operation={operation} />
            )}
            {drawn === undefined ? (
                <OverviewOf
                    acting={acting}
                    extensions={extensions}
                    fleet={fleet}
                    needs={needs}
                    now={now}
                    operations={operations}
                    seat={seat}
                />
            ) : (
                <drawn.Tab machine={machine} />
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
        return (
            <style href="graphite-machine" precedence="page">
                {sheet}
            </style>
        );
    }
    return (
        <>
            <style href="graphite-machine" precedence="page">
                {sheet}
            </style>
            {devices.kind === 'unread' ? (
                <p className="t3">{devices.said}</p>
            ) : (
                <Picking>
                    <Placed devices={devices.value} machine={route.machine} tab={route.tab} />
                </Picking>
            )}
        </>
    );
}

export const module: PageModule = { Page: MachinePage, routes: ['machine'] };
