import type { ReactElement } from 'react';

import type { Read } from '../../../../application/fleet/read.ts';
import { stamp } from '../../../../application/fleet/said.ts';
import type { Route } from '../../../../application/routes/route.ts';
import { deviceOf } from './view.ts';
import type { ShellView } from './view.ts';

// value: whether this device is read, and the list of the others is not.
export function othersUnread(read: Read<unknown>): boolean {
    return (
        read.kind === 'read' &&
        read.refresh?.kind === 'unread' &&
        read.refresh.call === 'devices.list'
    );
}

function words(read: Read<unknown>, now: number): string {
    const state = read.kind === 'read' ? read.refresh : read;
    const why = state?.kind === 'unread' ? state.said.replace(/\.$/u, '') : undefined;
    if (read.kind !== 'read') {
        return `The machines could not be read: ${why ?? 'no answer'}.`;
    }
    if (why !== undefined && othersUnread(read)) {
        return `Your other devices could not be read: ${why}.`;
    }
    const at = stamp(read.at, now);
    if (why !== undefined) {
        return `Machines last read at ${at}. The list could not be refreshed: ${why}.`;
    }
    return `${state?.retry ? 'This is taking longer than usual. ' : ''}Last read at ${at}.`;
}

// value: the word of the button that reads again: beside an act still running it names the read it repeats.
export function againOf(acting: string | undefined): string {
    return acting === undefined ? 'Try again' : 'Read again';
}

// invariant: a kept list says it is being read again, or how old it is, why, and how to ask it again.
export function Stale({
    again = againOf(undefined),
    also,
    now,
    read,
}: {
    readonly again?: string;
    readonly also?: (() => void) | undefined;
    readonly now: number;
    readonly read: Read<unknown>;
}): ReactElement {
    const state = read.kind === 'read' ? read.refresh : read;
    return (
        <div className="t3" role="status" style={{ padding: 'var(--sp2) var(--gutter)' }}>
            {state?.kind === 'unread' ? null : (
                <>
                    <span>Refreshing machines…</span>{' '}
                </>
            )}
            <span>{words(read, now)}</span>{' '}
            {state?.retry ? (
                <button
                    className="btn sm"
                    onClick={() => {
                        state.retry?.();
                        also?.();
                    }}
                    type="button"
                >
                    {again}
                </button>
            ) : null}
        </div>
    );
}

// value: whether a route is the page of a guest, which waits for a fresh list; no other page names one.
export function guestAt(view: ShellView, route: Route): boolean {
    return route.page === 'machine' && deviceOf(view, route.machine)?.id !== route.machine;
}
