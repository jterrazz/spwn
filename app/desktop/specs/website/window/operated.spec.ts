import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';

// value: the desktop on the demo with a feed of operations: web being made, and lab, whose make failed.
const OPERATING = '/proof.html?source=operating&page=machine/web';

describe('operated', () => {
    // invariant: LONG-ACTIONS section 5, drawn in a browser: the tray counts what runs, a machine being made is a
    // invariant: skeleton row with where its make stands, and one whose make failed says so (LA-L4 finding 4).
    test('draws the tray, the skeleton row of web being made and the row of lab not made', async () => {
        // Given - the desktop over a feed that holds a make that runs and one that failed
        const result = await website.visit(OPERATING, async (visitor) => {
            // When - the window is drawn on web's page
            await visitor.see(button('In progress: 1'));
            await visitor.see(content('Making · Step 2 of 3'));
            await visitor.see(content('Not made: the journal says why'));
        });

        // Then - nothing was refused on the way
        expect(result.errors.text).toBe('');
    });
});
