import { button, component, content } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

function at(hash: string): void {
    globalThis.history.replaceState(null, '', hash);
}

function reading(fleet: Fleet): ReactElement {
    return (
        <Overlaying>
            <Composed
                clock={() => Date.parse('2026-12-13T10:00:00Z')}
                find={() => undefined}
                fleet={fleet}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
    );
}

describe('gallery', () => {
    test('a long All grid draws its first 24 cards and one verb for the rest', async () => {
        // Given - the engine's Library of 16 files, served three times over
        at('#/library/gallery');
        const fleet = fixtureFleet({
            timer: { after: () => () => undefined },
            variant: 'unserved',
        });
        const wide: Fleet = {
            ...fleet,
            library: (heard) =>
                fleet.library((read) => {
                    heard(
                        read.kind === 'read'
                            ? {
                                  ...read,
                                  value: [0, 1, 2].flatMap((n) =>
                                      read.value.map((one) => ({
                                          ...one,
                                          id: `${one.id}-${String(n)}`,
                                      })),
                                  ),
                              }
                            : read,
                    );
                }),
        };
        const result = await component.render(reading(wide), async (visitor) => {
            await visitor.see(content('All · 48'));
            await visitor.click(button('Show the other 24'));
        });

        // Then - the rest was drawn once asked
        expect(result.html.text.match(/class="pcard"/gu)).toHaveLength(48);
    });
});
