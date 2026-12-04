import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { CASES, off } from './__setup__/probe.ts';

describe('chromium', () => {
    test.each(CASES)('state $name is drawn where the reference draws it', async ({ state }) => {
        // Given - the state drawn by the proof in Chromium, in the frame the reference was recorded in
        const { url } = await website.visit('/proof.html');
        const rows = await off(new URL(url).origin, state, 'cr');

        // Then - no part of it differs from the reference but by a difference that was decided
        expect(rows).toStrictEqual([]);
    });
});
