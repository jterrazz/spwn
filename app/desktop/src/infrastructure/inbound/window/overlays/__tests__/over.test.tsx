import { button, component, dialog, focused, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { redrawnBy } from '../../shell/__tests__/redrawn.ts';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { fleetOf, NOW } from './world.ts';

function Machines(): ReactElement {
    const { pair } = useOverlays();
    return (
        <>
            <h1 tabIndex={-1}>Machines</h1>
            <button onClick={pair} type="button">
                Open the sheet
            </button>
        </>
    );
}

const PAGES: readonly PageModule[] = [{ Page: Machines, routes: ['machines'] }];

// value: a web view that leaves the focus where it was on a click, as the one of a Mac does.
function unfocused(event: Event): void {
    event.preventDefault();
}

describe('over', () => {
    test('opening a sheet leaves the unchanged page underneath it alone', async () => {
        // Given - the Machines page and a button that opens a sheet
        globalThis.history.replaceState(null, '', '#/machines');
        let places: Awaited<ReturnType<typeof redrawnBy>> | undefined;
        await component.render(
            <Overlaid clock={() => NOW} fleet={fleetOf()} pages={PAGES} tabs={[]} />,
            async (visitor) => {
                await visitor.see(heading('Machines'));

                // When - the sheet opens without a change to the fleet
                places = await redrawnBy([{ name: 'h1', rows: 'main' }], async () => {
                    await visitor.click(button('Open the sheet'));
                    await visitor.see(dialog('Add a device'));
                });
                await visitor.press('Escape');
            },
        );

        // Then - the page stayed mounted without being drawn again
        expect(places).toStrictEqual([{ drawn: [], held: 1 }]);
    });

    test('a sheet gives the focus back to the button that opened it, where a click focuses none', async () => {
        // Given - a page whose title holds the focus, in a web view that focuses no button on a click
        globalThis.history.replaceState(null, '', '#/machines');
        document.addEventListener('mousedown', unfocused);
        let before: string | undefined;

        // When - a sheet is opened by a click, then left
        const result = await component.render(
            <Overlaid clock={() => NOW} fleet={fleetOf()} pages={PAGES} tabs={[]} />,
            async (visitor) => {
                document.querySelector<HTMLElement>('h1')?.focus();
                await visitor.see(focused(heading('Machines')));
                await visitor.click(button('Open the sheet'));
                before = document.querySelector('[aria-modal="true"]')?.tagName;
                await visitor.press('Escape');
                await visitor.see(focused(button('Open the sheet')));
            },
        );
        document.removeEventListener('mousedown', unfocused);

        // Then - the sheet was there, and is gone
        expect(before).toBe('DIV');
        expect(result.html.text).not.toContain('aria-modal');
    });
});
