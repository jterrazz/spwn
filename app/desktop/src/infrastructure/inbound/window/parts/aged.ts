import { useEffect, useState } from 'react';

import type { Read } from '../../../../application/fleet/read.ts';
import { asOf, stamp } from '../../../../application/fleet/said.ts';
import { usePage } from '../shell/context.tsx';
import { onSeen, unseen } from './unseen.ts';

// value: how long an answer is said with no date.
const FRESH = 120_000;

const MINUTE = 60_000;

// invariant: most answers are asked once per page. One still drawn past its freshness, or kept from a broken read,
// invariant: says when it was read. A new receipt of the same answer never makes it younger.
export function agedOf(read: Read<unknown>, now: number): string | undefined {
    return read.kind === 'read' && (read.kept || now - read.at >= FRESH)
        ? asOf(read.at, now, 'block')
        : undefined;
}

// value: the same age, in the words the Command post says it.
export function lastReadAt(read: Read<unknown>, now: number): string | undefined {
    if (read.kind !== 'read' || agedOf(read, now) === undefined) {
        return undefined;
    }
    const at = now - read.at < MINUTE ? asOf(read.at, now, 'block') : stamp(read.at, now);
    return `Last read ${at}`;
}

// invariant: "3 min ago" and the freshness of a figure move with the clock, not with the next answer. The page is
// invariant: drawn again at each interval while it is seen, at once when it is seen again, and never while it is not.
export function useTicks(every: number): void {
    const [, redraw] = useState(0);
    useEffect(() => {
        let ticking: ReturnType<typeof setInterval> | undefined;
        const tick = () => {
            redraw((times) => times + 1);
        };
        const follow = () => {
            globalThis.clearInterval(ticking);
            ticking = unseen() ? undefined : globalThis.setInterval(tick, every);
        };
        follow();
        const off = onSeen(() => {
            follow();
            if (!unseen()) {
                tick();
            }
        });
        return () => {
            globalThis.clearInterval(ticking);
            off();
        };
    }, [every]);
}

export function useNow(): number {
    const { clock } = usePage();
    useTicks(MINUTE);
    return clock();
}
