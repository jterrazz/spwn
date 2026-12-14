import { useCallback, useEffect, useState } from 'react';

import type { Ran } from '../../../../../application/fleet/gateway.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';
import type { Drawn } from './drawn.tsx';
import type { Guiding, Walked } from './guiding.ts';

// value: the class the window behind the Guide is blurred by, held by the page while the Guide is drawn.
const VEILED = 'guide';

export function useWalked(guiding: Guiding): undefined | Walked {
    const [walked, setWalked] = useState<Walked>();
    useEffect(() => guiding.follow(setWalked), [guiding]);
    return walked;
}

// invariant: while the Guide is drawn the window behind it is blurred and out of reach of a press; closed, the page
// invariant: is as it was.
export function useVeil(open: boolean): void {
    useEffect(() => {
        if (!open) {
            return;
        }
        document.body.classList.add(VEILED);
        return () => {
            document.body.classList.remove(VEILED);
        };
    }, [open]);
}

export type Walking = {
    readonly at: number;
    readonly busy: boolean;
    readonly go: (to: number) => void;
    readonly press: Drawn['press'];
    readonly ran: Ran | undefined;
};

// invariant: one act of a step runs at a time, begun in the work the composition holds; what it answered is said
// invariant: under its step, and forgotten once the step is left.
export function useWalking(begin: Begin, start: number): Walking {
    const [at, setAt] = useState(start);
    const [busy, setBusy] = useState(false);
    const [ran, setRan] = useState<Ran>();
    const go = useCallback((to: number): void => {
        setRan(undefined);
        setAt(to);
    }, []);
    const press = useCallback<Drawn['press']>(
        (act, then) => {
            setBusy(true);
            begin(async () => {
                try {
                    const answered = await act();
                    setRan(answered);
                    then?.(answered);
                } finally {
                    setBusy(false);
                }
            });
        },
        [begin],
    );
    return { at, busy, go, press, ran };
}

export type Naming = {
    readonly name: string;
    readonly save: (next: () => void) => void;
    readonly type: (name: string) => void;
};

// invariant: the name is saved by the engine on the way on, once per name typed; an empty field saves nothing, and a
// invariant: refusal keeps the step, said under it.
export function useNaming(guiding: Guiding, proposed: string, press: Drawn['press']): Naming {
    const [typed, setTyped] = useState<string>();
    const [saved, setSaved] = useState<string>();
    const name = typed ?? proposed;
    const save = (next: () => void): void => {
        const asked = name.trim();
        if (asked === '' || asked === saved) {
            next();
            return;
        }
        press(
            async () => await guiding.name(asked),
            (ran) => {
                if (ran.kind === 'done') {
                    setSaved(asked);
                    next();
                }
            },
        );
    };
    return { name, save, type: setTyped };
}
