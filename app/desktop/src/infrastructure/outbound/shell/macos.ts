import { invoke } from '@tauri-apps/api/core';

import type { Shell } from '../../../application/gateway/shell.ts';

// invariant: outside the process of the desktop nothing answers the shell, and the window is already on screen:
// invariant: a refused `window_ready` is nothing to say.
async function ready(): Promise<void> {
    try {
        await invoke('window_ready');
    } catch {
        return;
    }
}

/** The shell of macOS: the process of the desktop shows its window once the page has drawn. */
export const shell: Shell = {
    drawn: () => {
        void ready();
    },
    system: 'macos',
};
