import { useRef } from 'react';
import type { KeyboardEvent as Pressed, ReactElement, ReactNode } from 'react';

import { trapped } from './focus.ts';

// invariant: a raised layer closes on Escape and on a press of its scrim, never of itself, and keeps Tab inside.
export function Over({
    children,
    close,
    keyed,
    top = false,
}: {
    readonly children: ReactNode;
    readonly close: () => void;
    readonly keyed?: (event: Pressed) => void;
    readonly top?: boolean;
}): ReactElement {
    const over = useRef<HTMLDivElement>(null);
    return (
        <div
            className={top ? 'over high' : 'over'}
            onClick={(event) => {
                if (event.target === event.currentTarget) {
                    close();
                }
            }}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    close();
                } else if (event.key === 'Tab') {
                    trapped(event, over.current);
                } else {
                    keyed?.(event);
                }
            }}
            ref={over}
        >
            {children}
        </div>
    );
}
