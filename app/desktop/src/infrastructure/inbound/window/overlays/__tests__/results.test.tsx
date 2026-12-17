import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import { module as devices } from '../../pages/devices/page.tsx';
import { Choices } from '../../pages/extensions/choices.tsx';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { fleetOf, NOW } from './world.ts';

const choices: NonNullable<Fleet['choices']> = (read) => {
    read({
        kind: 'read',
        at: 1,
        kept: false,
        value: [
            {
                name: 'timezone',
                machines: [{ machine: 'lab', from: 'machine', pending: true, unknown: false }],
            },
        ],
    });
    return () => undefined;
};

function Page() {
    const overlays = useOverlays();
    return (
        <>
            <h1>Machines</h1>
            <Choices follow={choices} />
            <button
                onClick={(event) => {
                    overlays.menu('mac-mini-old', event.currentTarget);
                }}
                type="button"
            >
                Menu
            </button>
        </>
    );
}

async function visible({ verb, said }: { verb: string; said: string }) {
    globalThis.history.replaceState(null, '', verb === 'Link' ? '#/devices' : '#/machines');
    const base = fleetOf();
    const fleet: Fleet = {
        ...base,
        source: 'engine',
        built: () => true,
        run: async () => ({ kind: said === 'Reached lab' ? 'done' : 'refused', said }),
    };
    let visibleText;
    let live;
    await component.render(
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={[devices, { Page, routes: ['machines'] }]}
            tabs={[]}
        />,
        async (visitor) => {
            if (verb === 'Link') {
                await visitor.click(button('Add a device…'));
                await visitor.fill(field('Device name'), 'lab');
                await visitor.click(button('Continue →'));
            } else if (verb === 'Try now') {
                await visitor.click(button('Menu'));
                await visitor.see(content('Open full Journal'));
                await visitor.click(content('Try again now…'));
            } else if (verb === 'Set') {
                const level = document.querySelector<HTMLSelectElement>(
                    'select[aria-label="Level"]',
                );
                if (!level) {
                    throw new Error('Missing Level');
                }
                level.value = 'shared';
                level.dispatchEvent(new Event('change', { bubbles: true }));
                await visitor.fill(field('New value'), 'UTC');
                await visitor.click(button('Set…'));
            } else {
                await visitor.click(content('Why these values?'));
                await visitor.click(button('Refresh…'));
            }
            await visitor.click(button(verb, { exact: true }));
            await visitor.see(button('Dismiss'));
            visibleText = document.querySelector('aside[aria-label="Action result"]')?.textContent;
            await visitor.click(button('Dismiss'));
            await visitor.see(content(said));
            live = document.querySelector('#live')?.textContent;
        },
    );
    expect(visibleText).toContain(said);
    expect(live).toBe(said);
}
describe('results', () => {
    test.each([
        {
            verb: 'Set',
            said: 'Shared timezone choice saved · dev applied · lab pending (not reached) · bad failed (plugin.failed)',
        },
        { verb: 'Refresh', said: 'timezone · lab pending (not reached)' },
        { verb: 'Link', said: 'device.link.failed' },
        { verb: 'Try now', said: 'lab is offline' },
        { verb: 'Try now', said: 'Reached lab' },
    ])('shows and announces $said after confirmation', visible);
});
