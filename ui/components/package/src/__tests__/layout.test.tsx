import { button, component, dialog, within } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Button } from '../blocks.tsx';
import { Sheet } from '../layout.tsx';

describe('layout', () => {
    test('a sheet is a modal dialog named by its question, holding its answers', async () => {
        // Given - a sheet that asks a yes
        const sheet = createElement(Sheet, {
            actions: createElement(Button, {
                label: 'Stop',
                press: () => undefined,
                small: false,
                weight: 'primary',
            }),
            detail: 'The machine stops.',
            leave: () => undefined,
            title: 'Stop this machine?',
        });

        // When - its answer is looked for inside it, as a visitor names it
        const result = await component.render(sheet, async (visitor) => {
            await visitor.see(within(dialog('Stop this machine?'), button('Stop')));
        });

        // Then - the dialog says it is modal
        expect(result.html.text).toContain('aria-modal="true"');
    });
});
