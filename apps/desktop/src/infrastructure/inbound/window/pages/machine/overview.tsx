import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Extension, Need, Operation } from '../../../../../application/fleet/model.ts';
import { isOlder, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { heldBy } from '../../../../../application/fleet/rules.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { useActivity } from '../../parts/readings.ts';
import { useRead } from '../../shell/context.tsx';
import { FleetView } from '../../shell/fleet-view.tsx';
import { Overview } from '../../tabs/overview/overview.tsx';
import { widgetsOf } from '../../tabs/overview/widgets.ts';
import type { Acting } from './acting.ts';
import { valueOf } from './acting.ts';
import { idOf, stateOf } from './machine.ts';
import type { Seat } from './machine.ts';

function seriesOf<T>(read: Read<Served<T>>): T | undefined {
    const value = valueOf(read);
    return value === undefined ? undefined : servedOf(value);
}

const UNASKED_AWAKE: ReturnType<Fleet['awake']> = () => () => undefined;
function useExposed(fleet: Fleet, seat: Seat) {
    const id = idOf(seat);
    const accounts = useRead(useMemo(() => fleet.accounts(id), [fleet, id]));
    const network = useRead(useMemo(() => fleet.network(id), [fleet, id]));
    const awake = useRead(
        useMemo(
            () => (seat.kind === 'device' ? fleet.awake(id) : UNASKED_AWAKE),
            [fleet, id, seat.kind],
        ),
    );
    return { accounts, awake, network };
}

type Exposed = ReturnType<typeof useExposed>;

function awaitedOf(
    { accounts, awake, network }: Exposed,
    waiting: ReturnType<typeof useActivity>['waiting'],
): ReadonlySet<string> {
    const awaited: Readonly<Record<string, boolean>> = {
        accounts: accounts.kind === 'waiting',
        awake: awake.kind === 'waiting',
        ...waiting,
        disk: waiting.cpu,
        ports: network.kind === 'waiting',
    };
    return new Set(Object.keys(awaited).filter((key) => awaited[key] === true));
}

// value: what the page of a place reads to draw its overview, and the overview from it.
export function OverviewOf({
    acting,
    extensions,
    fleet,
    needs,
    operations,
    seat,
}: {
    readonly acting: Acting;
    readonly extensions: readonly Extension[];
    readonly fleet: Fleet;
    readonly needs: readonly Need[];
    readonly operations: readonly Operation[];
    readonly seat: Seat;
}): ReactElement {
    const id = idOf(seat);
    const { cpu, memory, older, waiting } = useActivity(id);
    const exposed = useExposed(fleet, seat);
    const { accounts, awake, network } = exposed;
    const state = stateOf(seat, heldBy(operations, id));
    const now = useNow();
    const aged = {
        accounts: agedOf(accounts, now),
        awake: agedOf(awake, now),
        ports: agedOf(network, now),
    };
    const widgets = widgetsOf({
        aged,
        cpu,
        accounts: seriesOf(accounts),
        network: seriesOf(network),
        awake: seriesOf(awake),
        extensions,
        memory,
        needs,
        now,
        operations,
        seat,
        state,
        waiting: awaitedOf(exposed, waiting),
    });
    return (
        <>
            <FleetView />
            <Overview
                acting={acting}
                needs={needs}
                now={now}
                older={older || [accounts, awake, network].some((read) => isOlder(read))}
                operations={operations}
                place={seat}
                widgets={
                    older || seat.device.reach !== 'ok'
                        ? widgets
                        : widgets.filter((x) => !['cpu', 'memory', 'disk'].includes(x.key))
                }
            />
        </>
    );
}
