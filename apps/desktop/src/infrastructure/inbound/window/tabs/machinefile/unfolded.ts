import { useCallback, useMemo, useState } from 'react';

import type { Unfolded } from './pressed.ts';

export function useUnfolded(): Unfolded {
    const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
    const toggle = useCallback((what: string): void => {
        setOpen((before) => {
            const after = new Set(before);
            if (after.has(what)) {
                after.delete(what);
            } else {
                after.add(what);
            }
            return after;
        });
    }, []);
    return useMemo(() => {
        const under = (prefix: string): ReadonlySet<string> =>
            new Set(
                [...open]
                    .filter((one) => one.startsWith(prefix))
                    .map((one) => one.slice(prefix.length)),
            );
        return {
            areas: under('area:'),
            detail: open.has('detail'),
            settings: under('setting:'),
            toggle,
        };
    }, [open, toggle]);
}
