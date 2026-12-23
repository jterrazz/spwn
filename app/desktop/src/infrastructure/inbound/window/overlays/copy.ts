import { useCallback } from 'react';

import type { Begin } from '../../../../application/gateway/work.ts';

// invariant: a line that holds a hidden value is copied exact, and is not repeated by the toast that says so.
export type Copy = (line: string, hidden?: boolean) => void;

export function useCopy(toast: (said: string) => void, begin: Begin): Copy {
    return useCallback(
        (line, hidden) => {
            begin(async () => {
                try {
                    await navigator.clipboard.writeText(line);
                } catch {
                    return;
                }
                toast(hidden === true ? 'Copied, with the hidden value' : `Copied: ${line}`);
            });
        },
        [toast, begin],
    );
}
