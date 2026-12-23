import { useMemo } from 'react';
import type { ReactElement } from 'react';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Extension, Need, Operation } from '../../../../../application/fleet/model.ts';
import { isOlder, servedOf } from '../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../application/fleet/read.ts';
import { agedOf, useNow } from '../../parts/aged.ts';
import { olderSaid } from '../../parts/older.tsx';
import { useActivity } from '../../parts/readings.ts';
import { useRead } from '../../shell/context.tsx';
import { Overview } from '../../tabs/overview/overview.tsx';
import { widgetsOf } from '../../tabs/overview/widgets.ts';
import type { Acting } from './acting.ts';
import { valueOf } from './acting.ts';
import { idOf, runningOn, stateOf } from './machine.ts';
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
    const { cpu, memory, older } = useActivity(id);
    const { accounts, awake, network } = useExposed(fleet, seat);
    const journal = useRead(fleet.journal);
    const state = stateOf(seat, runningOn(operations, id));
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
    });
    return (
        <Overview
            acting={acting}
            journal={valueOf(journal)}
            needs={needs}
            now={now}
            older={olderSaid({
                CPU: older,
                memory: older,
                accounts: isOlder(accounts),
                ports: isOlder(network),
                awake: isOlder(awake),
            })}
            operations={operations}
            place={seat}
            widgets={widgets}
        />
    );
}
