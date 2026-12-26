import { button, clock, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { returned } from '../../shell/holding.ts';

// value: what holds the focus once an overlay opened from a button has closed, on a page whose title held it or not.
async function heldAfter(titled: boolean): Promise<string> {
    let held = '';
    const page = (
        <div className="in">
            <h1 tabIndex={-1}>Machines</h1>
            <button type="button">Find</button>
        </div>
    );
    await component.render(page, async (visitor) => {
        await visitor.see(heading('Machines'));
        await visitor.see(button('Find'));
        if (titled) {
            document.querySelector('h1')?.focus();
        }
        using scheduler = clock.run('2026-12-06T10:00:00Z');
        returned(document.querySelector('button'));
        await clock.advance(0);
        held = document.activeElement?.tagName ?? '';
    });
    return held;
}

describe('focus', () => {
    test('a closed overlay gives the focus back to its opener, but never takes it from the title of a page it opened', async () => {
        // Given - an overlay closed over the page it was opened on, then one that opened a page
        const over = await heldAfter(false);
        const opened = await heldAfter(true);

        // Then - the button, then the title
        expect([over, opened]).toStrictEqual(['BUTTON', 'H1']);
    });
});
