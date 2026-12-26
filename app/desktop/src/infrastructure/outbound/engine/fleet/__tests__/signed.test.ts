import { describe, expect, test } from 'vitest';

import { accountsOf } from '../signed.ts';

describe('signed', () => {
    test('a service whose program is not on the machine is said not installed, never unreadable', () => {
        // Given - the engine's answer for a machine without Claude
        const claude = { label: 'Claude', provider: 'claude', state: 'unread', who: '' };

        // When - it says that the program is not there, then nothing of why
        const [read] = accountsOf({ signins: [{ ...claude, absent: true }] }) ?? [];
        const [unread] = accountsOf({ signins: [claude] }) ?? [];

        // Then - the first is a fact, the second a read that failed, and neither offers a sign-in
        expect(read).toMatchObject({
            absent: true,
            said: 'Claude is not installed on this machine',
            unknown: true,
        });
        expect(unread).toMatchObject({ said: 'Could not be read', unknown: true });
        expect(unread).not.toHaveProperty('absent');
    });
});
