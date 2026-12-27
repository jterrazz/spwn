import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed } from './__setup__/drawn.ts';
import { FLOORS, squeezed } from './__setup__/floor.ts';

afterAll(closed);

describe('floor-wk', () => {
    test.each(FLOORS)('$name holds', async ({ state }) => {
        // Given - the state in the smallest window, gone through by Tab before anything scrolls it
        const found = await squeezed(website, 'wk', state);

        // Then - nothing scrolls sideways, no control or title is cut, and every control can be pressed, by a pointer or by Tab
        expect(found).toStrictEqual({
            cut: [],
            errors: [],
            sideways: false,
            unreached: [],
            unseen: [],
        });
    });
});
