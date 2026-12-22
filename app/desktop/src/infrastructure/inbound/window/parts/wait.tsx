import { useEffect, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';
import { Stale } from '../shell/stale.tsx';

function useWaiting(except?: readonly string[]): Pending | undefined {
    const { fleet } = usePage();
    const [waiting, setWaiting] = useState<Pending>();
    useEffect(() => fleet.waiting?.(setWaiting, except), [fleet, except]);
    return waiting;
}

export function Waiting(): null | ReactElement {
    const { clock } = usePage();
    return notice(useWaiting(), clock());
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

// invariant: a stale list has its own notice, and every other read shares one: a chart and a meter waiting on the same
// invariant: request never offer two retries. A list that offers its retry presses the other's too, so an engine gone
// invariant: silent is one button, and an act still running is said beside it.
function Refreshing({ read }: { readonly read: Read<unknown> }): ReactElement {
    const { clock } = usePage();
    const now = clock();
    const other = useWaiting(DEVICES);
    const state = read.kind === 'read' ? read.refresh : read;
    const acting = other?.acting;
    const only: Pending | undefined =
        acting === undefined ? undefined : { acting, kind: 'waiting' };
    return (
        <>
            <Stale also={other?.retry} now={now} read={read} />
            {notice(state?.retry === undefined ? other : only, now)}
        </>
    );
}

// invariant: only the page of a guest is inert, while the list is asked.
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
    const waiting = refreshing?.kind === 'read' && refreshing.refresh?.kind !== 'unread';
    return (
        <>
            {refreshing === undefined ? <Waiting /> : <Refreshing read={refreshing} />}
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
