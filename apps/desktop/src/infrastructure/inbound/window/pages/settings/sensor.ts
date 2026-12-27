import { useEffect, useState } from 'react';

import type { Shell } from '../../../../../application/gateway/shell.ts';
import type { Begin } from '../../../../../application/gateway/work.ts';

// invariant: Touch ID is said to have no sensor only when the process read macOS saying so of this Mac; with no
// invariant: process, or before it answers, nothing is claimed.
export function useNoSensor(shell: Shell | undefined, begin: Begin): boolean {
    const [none, setNone] = useState(false);
    useEffect(() => {
        const read = shell?.permissions;
        if (read === undefined) {
            return;
        }
        let live = true;
        begin(async () => {
            const granted = await read();
            if (live) {
                setNone(granted?.['touch-id'] === 'unavailable');
            }
        });
        return () => {
            live = false;
        };
    }, [begin, shell]);
    return none;
}
