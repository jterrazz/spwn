import { useEffect, useRef } from 'react';
import type { ReactElement, ReactNode } from 'react';

import { heldIn, trapped, useFallen } from './focus.ts';
import { useStanding } from './standing.ts';

export type Key = Pick<
    KeyboardEvent,
    | 'ctrlKey'
    | 'defaultPrevented'
    | 'key'
    | 'metaKey'
    | 'preventDefault'
    | 'repeat'
    | 'shiftKey'
    | 'timeStamp'
> & { readonly target: EventTarget | null };

// value: what takes Return itself: a button or a list, but the one already picked of a row, which has nothing left to do.
const OWN =
    ':is(button, [role="option"]):not([aria-pressed="true"], [aria-selected="true"]), summary, a, select';

const taken = (target: EventTarget | null): boolean =>
    target instanceof Element && target.closest(OWN) !== null;

const answered = (event: Key, submit: () => void): void => {
    if (!event.defaultPrevented && !taken(event.target)) {
        event.preventDefault();
        submit();
    }
};

// invariant: a raised layer closes on Escape and on a press of its scrim, never of itself, and keeps Tab inside. Return
// invariant: gives its answer, `submit`, wherever the focus is but on a control that takes Return itself. The layer on top
// invariant: hears its keys even when the focus fell out of it, and takes the focus back. A Return made for what opened
// invariant: a sheet reaches nothing in it, a button included; the palette, `top`, takes any but one kept down.
export function Over({
    children,
    close,
    keyed,
    reading = false,
    stage,
    submit,
    top = false,
}: {
    readonly children: ReactNode;
    readonly close: () => void;
    readonly keyed?: (event: Key) => void;
    readonly reading?: boolean;
    readonly stage?: string | undefined;
    readonly submit?: (() => void) | undefined;
    readonly top?: boolean;
}): ReactElement {
    const over = useRef<HTMLDivElement>(null);
    const isEarly = useStanding(reading, top, stage);
    const heard = (event: Key): void => {
        if (isEarly(event)) {
            event.preventDefault();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            close();
        } else if (event.key === 'Tab') {
            trapped(event, over.current);
        } else if (event.key === 'Enter' && submit !== undefined) {
            answered(event, submit);
        } else {
            keyed?.(event);
        }
    };
    useFallen(over, heard);
    useEffect(() => {
        heldIn(over.current);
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
            onKeyDownCapture={(event) => {
                if (isEarly(event)) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }}
            ref={over}
        >
            {children}
        </div>
    );
}
