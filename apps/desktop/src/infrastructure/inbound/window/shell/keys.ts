import { useEffect } from 'react';
import type { RefObject } from 'react';

import { trapped } from './drawer.ts';
import type { Drawer } from './drawer.ts';

type Keyed = {
    readonly drawer: Drawer;
    readonly find: () => void;
    readonly nav: RefObject<HTMLElement | null>;
};

function pressedIn(event: KeyboardEvent, keyed: Keyed): void {
    const { drawer, find, nav } = keyed;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        find();
        return;
    }
    if (drawer.open && nav.current !== null) {
        if (event.key === 'Escape') {
            event.preventDefault();
            drawer.show(false);
        } else if (event.key === 'Tab') {
            trapped(event, nav.current);
        }
    }
}

export function useKeys(keyed: Keyed): void {
    useEffect(() => {
        const pressed = (event: KeyboardEvent): void => {
            pressedIn(event, keyed);
        };
        document.addEventListener('keydown', pressed);
        return () => {
            document.removeEventListener('keydown', pressed);
        };
    }, [keyed]);
}
