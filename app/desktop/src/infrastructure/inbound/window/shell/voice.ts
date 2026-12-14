import { useCallback, useMemo, useState } from 'react';

import type { Announce } from './context.tsx';

/** What the window says aloud: the words its one live region holds now, and how anything in it says the next. */
export type Voice = { readonly announce: Announce; readonly said: string };

// value: how long the live region stays empty before it says the next words, in milliseconds, so that the same words
// value: said twice are read twice.
const PAUSE = 30;

// invariant: the window has one live region, the shell's (`#live`), and one voice that fills it. Whoever holds the
// invariant: window above the shell (its overlays) makes the voice and hands it down; the shell makes its own otherwise.
export function useVoice(): Voice {
    const [said, setSaid] = useState('');
    const announce = useCallback((next: string): void => {
        setSaid('');
        globalThis.setTimeout(() => {
            setSaid(next);
        }, PAUSE);
    }, []);
    return useMemo(() => ({ announce, said }), [announce, said]);
}
