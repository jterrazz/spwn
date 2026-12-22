import { useEffect, useState } from 'react';

import type { Read } from '../../../../application/fleet/read.ts';
import { asOf } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';

// value: how long an answer is said with no date: two regular sampling intervals.
export const FRESH = 120_000;

const MINUTE = 60_000;

// invariant: most answers are asked once per page. One still drawn past its freshness, or kept from a broken read,
// invariant: says when it was read. A new receipt of the same answer never makes it younger.
export function agedOf(read: Read<unknown>, now: number): string | undefined {
    return read.kind === 'read' && (read.kept || now - read.at >= FRESH)
        ? asOf(read.at, now, 'block')
        : undefined;
}

// invariant: "3 min ago" and the freshness of a figure move with the clock, not with the next answer. The page is
// invariant: drawn again each minute while it is seen, at once when it is seen again, and never while it is hidden.
export function useNow(): number {
    const { clock } = usePage();
    const [, redraw] = useState(0);
    useEffect(() => {
        let ticking: ReturnType<typeof setInterval> | undefined;
        const tick = () => {
            redraw((times) => times + 1);
        };
        const follow = () => {
            globalThis.clearInterval(ticking);
            ticking = document.hidden ? undefined : globalThis.setInterval(tick, MINUTE);
        };
        const seen = () => {
            follow();
            if (!document.hidden) {
                tick();
            }
        };
        follow();
        document.addEventListener('visibilitychange', seen);
        return () => {
            globalThis.clearInterval(ticking);
            document.removeEventListener('visibilitychange', seen);
        };
    }, []);
    return clock();
}
