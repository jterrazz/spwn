import type { KeyboardEvent } from 'react';

// invariant: a card drawn as a link opens on Enter and Space as on a click, and nothing else it hears acts.
export function onEnter(open: () => void): (event: KeyboardEvent<HTMLElement>) => void {
    return (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open();
        }
    };
}
