import { useCallback } from 'react';

const ROOM = '--noticed';

// invariant: a notice stands over the end of the page, so the page grows by its height while it is there: every row can
// invariant: be scrolled clear of it.
export function useRoom(): (notice: HTMLElement) => () => void {
    return useCallback((notice: HTMLElement) => {
        const { style } = document.documentElement;
        const seen = new ResizeObserver(() => {
            style.setProperty(ROOM, `${String(notice.offsetHeight)}px`);
        });
        seen.observe(notice);
        return () => {
            seen.disconnect();
            style.removeProperty(ROOM);
        };
    }, []);
}
