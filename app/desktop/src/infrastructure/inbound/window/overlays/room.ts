import { useCallback } from 'react';

const ROOM = '--noticed';

// invariant: a notice stands over the end of the page, so the page grows by its height while it is there: every row can
// invariant: be scrolled clear of it.
export function useRoom(): (notice: HTMLElement) => () => void {
    return useCallback((notice: HTMLElement) => {
        const { style } = document.documentElement;
        const make = (): void => {
            style.setProperty(ROOM, `${String(notice.offsetHeight)}px`);
        };
        make();
        const seen = new ResizeObserver(make);
        seen.observe(notice);
        return () => {
            seen.disconnect();
            style.removeProperty(ROOM);
        };
    }, []);
}
