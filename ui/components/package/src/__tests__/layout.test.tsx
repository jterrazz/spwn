import { alertdialog, button, component, described, within } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Button } from '../blocks.tsx';
import { Sheet } from '../layout.tsx';

function asking(detail: string): ReturnType<typeof createElement> {
    return createElement(Sheet, {
        actions: createElement(Button, {
            label: 'Stop',
            press: () => undefined,
            small: false,
            weight: 'primary',
        }),
        detail,
        leave: () => undefined,
        title: 'Stop this machine?',
    });
}

describe('layout', () => {
    test('a sheet is a modal alert dialog named by its question, described by what it costs', async () => {
        // Given - a sheet that asks a yes, and says what the yes costs
        const sheet = asking('The machine stops.');

        // When - it is read by its question and its cost, and its answer looked for inside it
        const result = await component.render(sheet, async (visitor) => {
            await visitor.see(described(alertdialog('Stop this machine?'), 'The machine stops.'));
            await visitor.see(within(alertdialog('Stop this machine?'), button('Stop')));
        });

        // Then - the alert dialog says it is modal
        expect(result.html.text).toContain('aria-modal="true"');
    });

    test('a sheet that says no cost is described by nothing', async () => {
        // Given - a sheet whose question says no cost
        const sheet = asking('');

        // When - it is read by its question
        const result = await component.render(sheet, async (visitor) => {
            await visitor.see(described(alertdialog('Stop this machine?'), ''));
        });

        // Then - it points at no description
        expect(result.html.text).not.toContain('aria-describedby');
    });
});
