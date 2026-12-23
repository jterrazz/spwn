import { useCallback } from 'react';

import type { Begin } from '../../../../application/gateway/work.ts';

export function useCopy(toast: (said: string) => void, begin: Begin): (line: string) => void {
    return useCallback(
        (line: string): void => {
            begin(async () => {
                try {
                    await navigator.clipboard.writeText(line);
                } catch {
                    return;
                }
                toast(`Copied: ${line}`);
            });
        },
        [toast, begin],
    );
}
