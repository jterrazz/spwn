import { button, component, dialog, focused, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { line } from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { redrawnBy } from '../../shell/__tests__/redrawn.ts';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { libraryEngine } from './creating.ts';
import { fleetOf, NOW, stood } from './world.ts';

function Machines(): ReactElement {
    const { pair, spawn } = useOverlays();
    return (
        <>
            <h1 tabIndex={-1}>Machines</h1>
            <button onClick={pair} type="button">
                Open the sheet
            </button>
            <button
                onClick={() => {
                    spawn();
                }}
                type="button"
            >
                Spawn
            </button>
        </>
    );
}

const PAGES: readonly PageModule[] = [{ Page: Machines, routes: ['machines', 'machine'] }];

const claim = {
    call: 'machines.create',
    cancellable: true,
    id: 'creating',
    label: 'Creating Lab',
    started: 1,
    state: 'running',
    steps: [],
    target: { kind: 'machine', name: 'lab-2' },
};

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

    test('a sheet leaves the page alone after a creation of this window too', async () => {
        // Given - a computer this window made, and the Machines page again
        const { engine, fleet } = libraryEngine('webdev');
        globalThis.history.replaceState(null, '', '#/machines');
        let places: Awaited<ReturnType<typeof redrawnBy>> | undefined;
        await component.render(
            <Overlaid clock={() => NOW} fleet={fleet} pages={PAGES} tabs={[]} />,
            async (visitor) => {
                await visitor.click(button('Spawn'));
                await visitor.click(button('Create only', { exact: false }));
                const create = engine.of('machines.create')[0];
                create?.tell(line({ operation: claim }));
                await visitor.see(button('Cancel creation'));
                create?.tell(line({ answer: { id: 'lab-2', name: 'Lab', state: 'stopped' } }));
                await visitor.gone(button('Cancel creation'));
                globalThis.location.assign('#/machines');
                await visitor.see(button('Open the sheet'));
                await stood();

                // When - a sheet opens without a change to the fleet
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
