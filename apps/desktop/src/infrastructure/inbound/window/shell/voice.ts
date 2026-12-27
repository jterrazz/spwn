import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Announce } from './context.tsx';

/** What the window says aloud: the words its one live region holds now, and how anything in it says the next. */
export type Voice = { readonly announce: Announce; readonly said: string };

// value: how long the live region stays empty before it says the next words, in milliseconds, so that the same words
// value: said twice are read twice.
const PAUSE = 30;

// value: how long it keeps them, in milliseconds: longer than the longest is read.
const KEPT = 15_000;

// invariant: the window has one live region, the shell's (`#live`), and one voice that fills it. Whoever holds the
// invariant: window above the shell (its overlays) makes the voice and hands it down; the shell makes its own otherwise.
// invariant: The region says what just happened: words once read leave it, so none is found there when it is no longer true.
export function useVoice(): Voice {
    const [said, setSaid] = useState('');
    const next = useRef<ReturnType<typeof setTimeout>>(undefined);
    const announce = useCallback((words: string): void => {
        globalThis.clearTimeout(next.current);
        setSaid('');
        next.current = globalThis.setTimeout(() => {
            setSaid(words);
            next.current = globalThis.setTimeout(() => {
                setSaid('');
            }, KEPT);
        }, PAUSE);
    }, []);
    useEffect(
        () => () => {
            globalThis.clearTimeout(next.current);
        },
        [],
    );
    return useMemo(() => ({ announce, said }), [announce, said]);
}
