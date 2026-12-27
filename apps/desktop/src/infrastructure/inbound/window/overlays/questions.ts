import { useCallback, useEffect, useMemo, useRef } from 'react';

import type { Ask, Opens } from '../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../application/fleet/gateway.ts';
import type { Layer, Layering } from './held.ts';

// value: how long a question may be read before it opens unread: one read sooner opens whole, and nothing flashes.
const SOON = 40;

const isReading = (layer: Layer | null): boolean =>
    layer?.kind === 'confirm' && layer.reading === true;

type Turns = {
    // value: opens what is still read a moment later, unless it is answered or dropped before.
    readonly later: (open: () => void) => () => void;
    // value: the turn of the next question: the one of the reading it takes the place of, else a new one.
    readonly placed: () => number;
};

function useTurns(now: Layering['now']): Turns {
    const turn = useRef(0);
    const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(
        () => () => {
            clearTimeout(soon.current);
        },
        [],
    );
    return useMemo(
        () => ({
            later: (open) => {
                const timer = setTimeout(open, SOON);
                soon.current = timer;
                return () => {
                    clearTimeout(timer);
                };
            },
            placed: () => {
                clearTimeout(soon.current);
                turn.current += isReading(now()) ? 0 : 1;
                return turn.current;
            },
        }),
        [now],
    );
}

// invariant: a press opens its question at once: when what it asks is not read soon, the sheet opens saying it is read, and
// invariant: the question takes its place without moving it. One left meanwhile is never asked.
export function useQuestions({ close, now, remember, shown }: Layering): {
    readonly opens: Opens;
    readonly shows: Ask;
} {
    const { later, placed } = useTurns(now);
    const opens = useCallback<Opens>(
        (act) => {
            const left = new AbortController();
            const layer: Layer = {
                act,
                kind: 'confirm',
                reading: true,
                settle: () => {
                    left.abort();
                },
                turn: placed(),
            };
            remember();
            let drop: (() => void) | undefined;
            if (isReading(now())) {
                shown(layer);
            } else if (act.asks !== false) {
                drop = later(() => {
                    shown(layer);
                });
            }
            return {
                close: () => {
                    drop?.();
                    if (now() === layer) {
                        close();
                    }
                },
                signal: left.signal,
            };
        },
        [close, later, now, placed, remember, shown],
    );
    const shows = useCallback<Ask>(
        async (act) =>
            act.asks === false
                ? { kind: 'yes' }
                : await new Promise<Answer | undefined>((resolve) => {
                      remember();
                      shown({ act, kind: 'confirm', settle: resolve, turn: placed() });
                  }),
        [placed, remember, shown],
    );
    return { opens, shows };
}
