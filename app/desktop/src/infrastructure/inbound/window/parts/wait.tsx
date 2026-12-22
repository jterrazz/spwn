import { useEffect, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';
import { Stale } from '../shell/stale.tsx';

export function Waiting({ except }: { readonly except?: readonly string[] | undefined }): null | ReactElement {
    const { fleet, clock } = usePage();
    const [waiting, setWaiting] = useState<Pending>();
    useEffect(() => fleet.waiting?.(setWaiting, except), [fleet, except]);
    return notice(waiting, clock());
}

function notice(read: Pending | undefined, now: number): null | ReactElement {
    if (!read || (!read.retry && read.acting === undefined)) {
        return null;
    }
    return (
        <div className="row waiting" role="status">
            {read.acting}
            {read.retry &&
                (read.kind === 'waiting' ? 'This is taking longer than usual.' : read.said)}
            {read.last === undefined ? null : ` Last read at ${stamp(read.last, now)}.`}
            {read.retry ? (
                <button className="btn sm" onClick={read.retry} type="button">
                    Try again
                </button>
            ) : null}
        </div>
    );
}

// value: the reads the devices are drawn from, whose one notice is the list's while it is stale.
const DEVICES = ['machines.watch', 'machines.show', 'devices.list'];

// invariant: the list of the machines has its own notice, and every other read shares one: a chart and a meter waiting
// invariant: on the same request never offer two retries. Only the page of a guest is inert, while the list is asked.
export function PageReads({
    children,
    guest,
    page,
    refreshing,
}: {
    readonly children: ReactNode;
    readonly guest: boolean;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly refreshing: Read<unknown> | undefined;
}): ReactElement {
    const { clock } = usePage();
    const waiting = refreshing?.kind === 'read' && refreshing.refresh?.kind !== 'unread';
    return (
        <>
            {refreshing === undefined ? null : <Stale now={clock()} read={refreshing} />}
            <Waiting except={refreshing === undefined ? undefined : DEVICES} />
            <div aria-busy={waiting} className="pg" ref={page}>
                <div className="in" inert={waiting && guest}>
                    {children}
                </div>
            </div>
        </>
    );
}

export function Bones(): ReactElement {
    return (
        <div aria-busy="true" aria-label="Reading devices" className="skeleton" role="status">
            <div className="bones" />
            <div className="bones" />
            <div className="bones" />
        </div>
    );
}
