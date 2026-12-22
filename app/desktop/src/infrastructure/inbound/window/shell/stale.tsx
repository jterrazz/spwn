import type { ReactElement } from 'react';

import { stamp } from '../../../../application/fleet/said.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';

// invariant: a kept list says it is being read again, or how old it is, why, and how to ask it again.
export function Stale({
    clock,
    read,
}: {
    readonly clock: () => number;
    readonly read: NonNullable<ShellView['refreshing']>;
}): ReactElement {
    const { refresh } = read;
    return (
        <div className="t3" role="status" style={{ padding: 'var(--sp2) var(--gutter)' }}>
            {refresh?.kind === 'unread' ? (
                <>
                    <span>
                        {`Machines last read at ${stamp(read.at, clock())}. The list could not be refreshed: ${refresh.said}.`}
                    </span>{' '}
                    <button className="btn sm" onClick={refresh.retry} type="button">
                        Try again
                    </button>
                </>
            ) : (
                'Refreshing machines…'
            )}
        </div>
    );
}

// value: whether a route is the page of a guest, which waits for a fresh list; no other page names one.
export function guestAt(view: ShellView, route: Route): boolean {
    return route.page === 'machine' && deviceOf(view, route.machine)?.id !== route.machine;
}
