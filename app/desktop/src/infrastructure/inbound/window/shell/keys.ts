import { useEffect } from 'react';
import type { RefObject } from 'react';

import { trapped } from './drawer.ts';
import type { Drawer } from './drawer.ts';
import type { Soon } from './space.tsx';

type Keyed = {
    readonly drawer: Drawer;
    readonly find: () => void;
    readonly nav: RefObject<HTMLElement | null>;
    readonly note: null | Soon;
    readonly setNote: (note: null | Soon) => void;
};

function pressedIn(event: KeyboardEvent, keyed: Keyed): void {
    const { drawer, find, nav, note, setNote } = keyed;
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
        return;
    }
    if (note !== null && event.key === 'Escape') {
        setNote(null);
    }
}

export function useKeys(keyed: Keyed): void {
    useEffect(() => {
        const pressed = (event: KeyboardEvent): void => {
            pressedIn(event, keyed);
        };
        const clicked = (event: MouseEvent): void => {
            if (
                keyed.note !== null &&
                !(event.target instanceof Element && event.target.closest('[data-sp]'))
            ) {
                keyed.setNote(null);
            }
        };
        document.addEventListener('keydown', pressed);
        document.addEventListener('click', clicked);
        return () => {
            document.removeEventListener('keydown', pressed);
            document.removeEventListener('click', clicked);
        };
    }, [keyed]);
}
