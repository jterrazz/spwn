import { component, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

describe('about', () => {
    test('a source that gives a Machinefile its licence and its guardrails has both drawn', async () => {
        // Given - the designer's Machinefile with what it needs and what holds it, as no engine says yet
        globalThis.history.replaceState(null, '', '#/library/design');
        const fleet = fixtureFleet({ timer: { after: () => () => undefined } });
        const library: Fleet['library'] = (tell) =>
            fleet.library((read) => {
                tell(
                    read.kind === 'read'
                        ? {
                              ...read,
                              value: read.value.map((one) => ({
                                  ...one,
                                  guardrails: ['It can only open pull requests'],
                                  licence: 'Adobe or Affinity',
                              })),
                          }
                        : read,
                );
            });
        const result = await component.render(
            <Overlaying>
                <Composed
                    clock={() => Date.parse('2026-12-13T10:00:00Z')}
                    find={() => undefined}
                    fleet={{ ...fleet, library }}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(content('None yet.'));
            },
        );

        // Then - each once, in its place
        expect(result.content.text).toContain('it needs adobe or affinity.');
        expect(result.html.text).toMatch(/class="guard">It can only open pull requests</u);
    });
});
