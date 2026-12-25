import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { heldIn, trapped, useFallen } from './focus.ts';

export type Key = Pick<
    KeyboardEvent,
    'ctrlKey' | 'defaultPrevented' | 'key' | 'metaKey' | 'preventDefault' | 'shiftKey'
> & { readonly target: EventTarget | null };

// value: what takes Return itself: a button or a list, but the one already picked of a row, which has nothing left to do.
const OWN =
    ':is(button, [role="option"]):not([aria-pressed="true"], [aria-selected="true"]), summary, a, select';

const taken = (target: EventTarget | null): boolean =>
    target instanceof Element && target.closest(OWN) !== null;

// invariant: a raised layer closes on Escape and on a press of its scrim, never of itself, and keeps Tab inside. Return
// invariant: gives its answer, `submit`, wherever the focus is but on a control that takes Return itself. The layer on top
// invariant: hears its keys even when the focus fell out of it, and takes the focus back.
export function Over({
    children,
    close,
    keyed,
    submit,
    top = false,
}: {
    readonly children: ReactNode;
    readonly close: () => void;
    readonly keyed?: (event: Key) => void;
    readonly submit?: (() => void) | undefined;
    readonly top?: boolean;
}): ReactElement {
    const over = useRef<HTMLDivElement>(null);
    const heard = (event: Key): void => {
        if (event.key === 'Escape') {
            event.preventDefault();
            close();
        } else if (event.key === 'Tab') {
            trapped(event, over.current);
        } else if (event.key === 'Enter' && submit !== undefined) {
            if (!event.defaultPrevented && !taken(event.target)) {
                event.preventDefault();
                submit();
            }
        } else {
            keyed?.(event);
        }
    };
    useFallen(over, heard);
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            heldIn(over.current);
        });
        return () => {
            cancelAnimationFrame(frame);
        };
    });
    return (
        <div
            className={top ? 'over high' : 'over'}
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    close();
                }
            }}
            onKeyDown={heard}
            ref={over}
        >
            {children}
        </div>
    );
}
