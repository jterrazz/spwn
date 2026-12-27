import { button, component, content, field } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../application/fleet/read.ts';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { fleetOf, NOW } from './world.ts';

function Finding(): ReactElement {
    const { palette } = useOverlays();
    return (
        <button onClick={palette} type="button">
            Find
        </button>
    );
}

const PAGES: readonly PageModule[] = [{ Page: Finding, routes: ['machines'] }];

const waiting =
    <T,>(): Follow<T> =>
    () =>
    () =>
        undefined;

const unread =
    <T,>(): Follow<T> =>
    (told) => {
        told({ kind: 'unread', said: 'Spwn could not read it.' });
        return () => undefined;
    };

// value: what the palette answers to a word nothing it holds matches.
async function looked(over: Partial<Fleet>, says: string): Promise<string> {
    globalThis.history.replaceState(null, '', '#/machines');
    let said = '';
    await component.render(
        <Overlaid clock={() => NOW} fleet={{ ...fleetOf(), ...over }} pages={PAGES} tabs={[]} />,
        async (visitor) => {
            await visitor.click(button('Find', { exact: true }));
            await visitor.fill(field('Find a machine, a page or an action…'), 'qwertyuiop');
            await visitor.see(content(says));
            said = document.querySelector('.palb .empty')?.textContent ?? '';
        },
    );
    return said;
}

const HELD: readonly (readonly [string, Partial<Fleet>, 'late' | 'none' | 'unread'])[] = [
    ['is still reading its machines', { devices: waiting() }, 'late'],
    ['is still reading its Library', { library: waiting() }, 'late'],
    ['could not read its machines', { devices: unread() }, 'unread'],
    ['read everything', {}, 'none'],
];

describe('palette', () => {
    test.each(HELD)(
        'a window that %s says so of a word nothing matches',
        async (_, over, state) => {
            // Given - what the window holds then
            const says = {
                late: 'Still reading your machines and Library.',
                none: 'Nothing matches.',
                unread: 'Nothing matches in what Spwn could read.',
            }[state];

            // When - a word nothing matches is typed
            const said = await looked(over, says);

            // Then - it is said to match nothing only once everything was read
            expect(said).toBe(says);
        },
    );
});
