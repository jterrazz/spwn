import { useEffect, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';

export function Waiting(): null | ReactElement {
    const { fleet, clock } = usePage();
    const [waiting, setWaiting] = useState<Pending>();
    useEffect(() => fleet.waiting?.(setWaiting), [fleet]);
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

function Refreshing({
    read,
}: {
    readonly read: Extract<Read<unknown>, { kind: 'read' }>;
}): ReactElement {
    const { clock } = usePage();
    const now = clock();
    return (
        <div className="t3" style={{ padding: 'var(--sp2) var(--gutter)' }}>
            {notice(read.refresh && { ...read.refresh, last: read.at }, now) ?? (
                <div role="status">
                    <span>Refreshing machines…</span> Last read at {stamp(read.at, now)}.
                </div>
            )}
        </div>
    );
}

// invariant: small readings share one notice. A chart and a meter waiting on the same
// invariant: request never offer two retries. The retained page cannot act during revalidation.
export function PageReads({
    children,
    page,
    refreshing,
}: {
    readonly children: ReactNode;
    readonly page: RefObject<HTMLDivElement | null>;
    readonly refreshing: Extract<Read<unknown>, { kind: 'read' }> | undefined;
}): ReactElement {
    return (
        <>
            {refreshing === undefined ? <Waiting /> : <Refreshing read={refreshing} />}
            <div aria-busy={refreshing?.refresh?.kind === 'waiting'} className="pg" ref={page}>
                <div className="in" inert={refreshing !== undefined}>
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
