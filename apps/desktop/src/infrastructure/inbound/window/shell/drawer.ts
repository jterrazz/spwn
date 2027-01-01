import { useCallback, useEffect, useMemo, useState } from 'react';
import type { RefObject } from 'react';

import { titleKept } from './holding.ts';

// value: the width under which the sidebar becomes a drawer.
const PHONE = 720;

export function phone(): boolean {
    return globalThis.innerWidth <= PHONE;
}

export type Drawer = {
    readonly open: boolean;
    readonly show: (open: boolean) => void;
    readonly small: boolean;
};

function focusAfter(open: boolean, nav: RefObject<HTMLElement | null>): void {
    globalThis.setTimeout(() => {
        if (open) {
            const mark =
                nav.current?.querySelector<HTMLElement>('[aria-current=page]') ??
                nav.current?.querySelector<HTMLElement>('button');
            mark?.focus();
        } else if (phone() && !titleKept()) {
            document.querySelector<HTMLElement>('.ib.navt')?.focus();
        }
    }, 0);
}

export function useDrawer(nav: RefObject<HTMLElement | null>): Drawer {
    const [open, setOpen] = useState(false);
    const [small, setSmall] = useState(phone);
    useEffect(() => {
        const resized = (): void => {
            setSmall(phone());
            if (!phone()) {
                setOpen(false);
            }
        };
        globalThis.addEventListener('resize', resized);
        return () => {
            globalThis.removeEventListener('resize', resized);
        };
    }, []);
    useEffect(() => {
        document.body.classList.toggle('navopen', open);
    }, [open]);
    const show = useCallback(
        (next: boolean): void => {
            setOpen(next);
            focusAfter(next, nav);
        },
        [nav],
    );
    return useMemo(() => ({ open: open && small, show, small }), [open, show, small]);
}

export function trapped(event: KeyboardEvent, within: HTMLElement): void {
    const stops = [...within.querySelectorAll<HTMLElement>('button:not(:disabled),[href]')].filter(
        (each) => each.tabIndex >= 0 && each.offsetParent !== null,
    );
    const head = stops[0];
    const tail = stops.at(-1);
    if (head === undefined || tail === undefined) {
        return;
    }
    if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
    } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
    }
}
