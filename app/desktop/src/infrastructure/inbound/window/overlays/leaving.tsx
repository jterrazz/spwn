import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { onSeen, unseen } from '../parts/unseen.ts';

// value: how long a success that asks for nothing stays before it leaves by itself.
export const LEAVES_MS = 6000;

// invariant: a success leaves by itself, but never from under a pointer or the focus, which a voice moves with it. Its
// invariant: one timer ends with it, and a refusal or a result that offers an act has none. A window nobody sees counts
// invariant: no time.
function useLeaving(leaves: boolean, leave: () => void) {
    const [pointed, point] = useState(false);
    const [focused, focus] = useState(false);
    const hidden = useSyncExternalStore(onSeen, unseen);
    const waits = leaves && !hidden && !pointed && !focused;
    useEffect(() => {
        if (!waits) {
            return;
        }
        const timer = globalThis.setTimeout(leave, LEAVES_MS);
        return () => {
            globalThis.clearTimeout(timer);
        };
    }, [leave, waits]);
    return {
        onBlur: () => {
            focus(false);
        },
        onFocus: () => {
            focus(true);
        },
        onPointerEnter: () => {
            point(true);
        },
        onPointerLeave: () => {
            point(false);
        },
    };
}

// value: the notice of a result, which leaves by itself when it asks for nothing.
export function Leaving({
    children,
    leave,
    leaves,
}: {
    readonly children: ReactNode;
    readonly leave: () => void;
    readonly leaves: boolean;
}): ReactElement {
    const stay = useLeaving(leaves, leave);
    return (
        <aside aria-label="Action result" className="act-result" {...stay}>
            {children}
        </aside>
    );
}
