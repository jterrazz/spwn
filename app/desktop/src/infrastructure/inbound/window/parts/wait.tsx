import { useCallback, useMemo, useState } from 'react';
import type { ReactElement, ReactNode, RefObject } from 'react';

import type { Follow, Pending, Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import { PageGiven, usePage, useReading } from '../shell/context.tsx';
import type { Delay, Delayed } from '../shell/context.tsx';

// invariant: only the reader that owns the pending request can replace it. A refresh
// invariant: keeps the date of the last answer, never its figures or its approval.
export function useRetry<T>(follow: Follow<T>): [Read<T>, null | ReactElement] {
    const { clock } = usePage();
    const { read, last } = useReading(follow);
    // invariant: the shell dates a retained fleet. A current list can still lack its plan.
    const pending = read.kind === 'read' ? (read.kept ? undefined : read.refresh) : read;
    return [read, pending === undefined ? null : notice(pending, last, clock())];
}

function notice(read: Pending, last: number | undefined, now: number): null | ReactElement {
    return read.retry === undefined ? null : (
        <div className="row waiting" role="status">
            {read.kind === 'waiting' ? 'This is taking longer than usual.' : read.said}
            {last === undefined ? null : ` Last read at ${stamp(last, now)}.`}
            <button className="btn sm" onClick={read.retry} type="button">
                Try again
            </button>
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
            {notice(read.refresh ?? { kind: 'waiting' }, read.at, now) ?? (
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
    const given = usePage();
    const [waiting, setWaiting] = useState<readonly Delay[]>([]);
    const delayed = useCallback<Delayed>((one) => {
        setWaiting((all) => [...all, one]);
        return () => {
            setWaiting((all) => all.filter((item) => item !== one));
        };
    }, []);
    const context = useMemo(() => ({ ...given, delayed }), [given, delayed]);
    const first = waiting[0];
    const slow = first === undefined ? null : notice(first.read, first.last, given.clock());
    return (
        <PageGiven.Provider value={context}>
            {refreshing === undefined ? slow : <Refreshing read={refreshing} />}
            <div aria-busy={refreshing?.refresh?.kind === 'waiting'} className="pg" ref={page}>
                <div className="in" inert={refreshing !== undefined}>
                    {children}
                </div>
            </div>
        </PageGiven.Provider>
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
