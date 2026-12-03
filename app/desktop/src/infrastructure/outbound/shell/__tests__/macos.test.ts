import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, test, vi } from 'vitest';

import { measured } from '../macos.ts';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const answered = vi.mocked(invoke);

beforeEach(() => {
    answered.mockReset();
});

describe('macos shell', () => {
    test('what the process read of this Mac is its chip and the bytes free, as window_mac names them', async () => {
        // Given - the process answers an Apple silicon Mac, then an Intel Mac
        answered.mockResolvedValueOnce({ arm64: true, free: 182_000_000_000 });
        answered.mockResolvedValueOnce({ arm64: false, free: 0 });

        // When - the shell reads it twice
        const read = [await measured(), await measured()];

        // Then - each is read as the process said it, by the call window_mac
        expect(read).toStrictEqual([
            { chip: 'apple', free: 182_000_000_000 },
            { chip: 'other', free: 0 },
        ]);
        expect(answered.mock.calls).toStrictEqual([['window_mac'], ['window_mac']]);
    });

    test('an answer the shell cannot read, or no process, is no Mac read', async () => {
        // Given - a field renamed, a free count below zero, a free count in words, and no process to answer
        answered.mockResolvedValueOnce({ apple: true, free: 1 });
        answered.mockResolvedValueOnce({ arm64: true, free: -1 });
        answered.mockResolvedValueOnce({ arm64: true, free: '182' });
        answered.mockRejectedValueOnce(new Error('no process'));

        // When - the shell reads each
        const read = [await measured(), await measured(), await measured(), await measured()];

        // Then - none is read, so the Guide says Not read
        expect(read).toStrictEqual([undefined, undefined, undefined, undefined]);
    });
});
