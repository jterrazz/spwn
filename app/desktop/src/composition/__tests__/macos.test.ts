import { describe, expect, test } from 'vitest';

import { desktop } from '../macos.ts';

describe('macos', () => {
    // invariant: the window of macOS says the name its process names, and no name of its own: where no process names
    // invariant: one, it opens no window (NEXT-NAMES read finding 2, no product default).
    test('the desktop of macOS opens no window where no process names its app', async () => {
        // Given - no process of the desktop, so nothing answers what its launch is

        // When - the desktop of macOS is started
        const started = desktop(undefined);

        // Then - it refuses, by why, and never opens a window in a name of its own
        await expect(started).rejects.toThrow(
            'the process of the desktop named no app, so no window is opened in its name',
        );
    });
});
