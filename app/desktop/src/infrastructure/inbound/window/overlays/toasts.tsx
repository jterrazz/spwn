import { Dot, Toast } from '@spwn/components/graphite';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import { spoken } from '../parts/worded.tsx';

// value: how long a toast stays.
export const TOAST_MS = 2600;

type Toasted = { readonly id: number; readonly said: string };

// invariant: a toast says an act with no row to show it (a copied command, a value set, the upkeep time) and leaves
// invariant: after 2.6 s; a refusal is never a toast.
export function useToasts(): readonly [readonly Toasted[], (said: string) => void] {
    const [toasts, setToasts] = useState<readonly Toasted[]>([]);
    const next = useRef(0);
    const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
    useEffect(
        () => () => {
            for (const timer of timers.current) {
                clearTimeout(timer);
            }
        },
        [],
    );
    const toast = useCallback((said: string): void => {
        next.current += 1;
        const id = next.current;
        setToasts((before) => [...before, { id, said }]);
        timers.current.push(
            setTimeout(() => {
                setToasts((before) => before.filter((one) => one.id !== id));
            }, TOAST_MS),
        );
    }, []);
    return [toasts, toast];
}

export function Toasts({ toasts }: { readonly toasts: readonly Toasted[] }): ReactElement {
    return (
        <div id="toasts">
            {toasts.map((one) => (
                <Toast key={one.id}>
                    <Dot tone="ok" />
                    {spoken(one.said)}
                </Toast>
            ))}
        </div>
    );
}
