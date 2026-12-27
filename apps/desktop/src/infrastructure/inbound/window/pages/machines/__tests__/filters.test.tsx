import { button, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { clock, titled, told } from '../../overview/__tests__/titled.ts';
import { module } from '../page.tsx';

const NOW = Date.parse('2026-12-13T10:00:00Z');

describe('filters', () => {
    test('the check the list is filtered on is said by its title', async () => {
        // Given - Machines opened from a failing check that the Library titles
        globalThis.history.replaceState(null, '', '#/machines?check=clock-synced');
        const fleet = {
            ...fixtureFleet({ timer: { after: () => () => undefined } }),
            health: told([clock]),
            library: told(titled),
        };
        const result = await component.render(
            <Overlaying>
                <Composed
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={fleet}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(button('Clock check fails Remove this filter'));
            },
        );

        // Then - never by its short name
        expect(result.content.text).not.toContain('clock-synced');
    });
});
