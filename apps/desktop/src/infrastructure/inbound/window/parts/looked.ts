import { useEffect } from 'react';

import type { Device } from '../../../../application/fleet/model.ts';
import { usePage } from '../shell/context.tsx';

// invariant: a linked Mac is asked once as a page about it opens. The page draws without the answer, and an answer that
// invariant: moves nothing but its reach asks nothing again.
export function useLooked(devices: readonly Device[]): void {
    const { fleet } = usePage();
    const names = devices
        .filter((one) => one.linked === true)
        .map((one) => one.name)
        .join('\n');
    useEffect(() => {
        if (names !== '') {
            fleet.look?.(names.split('\n'));
        }
    }, [fleet, names]);
}
