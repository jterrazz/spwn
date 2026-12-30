import { button, component, content, link } from '@jterrazz/test';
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
        // Given - 48 different project files on a single shelf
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
                                      read.value.map((one, index) => ({
                                          ...one,
                                          source: 'project',
                                          title: `Workshop ${String(n * 16 + index + 1).padStart(2, '0')}`,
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
            await visitor.see(link('Workshop 24'));
            await visitor.gone(link('Workshop 25'));

            // When - the reader opens the second half of the shelf
            await visitor.click(button('Show the other 24'));
            await visitor.see(link('Workshop 25'));
            await visitor.gone(button('Show the other 24'));
        });

        // Then - each title is readable once, including the last file
        expect(result.content.text.match(/Workshop [0-9]{2}/gu)).toStrictEqual(
            Array.from(
                { length: 48 },
                (_, index) => `Workshop ${String(index + 1).padStart(2, '0')}`,
            ),
        );
    });

    test('names each shared source whose files are missing, with the act that repairs a moved one', async () => {
        // Given - a source whose clone moved, and one that could not be read
        at('#/library/gallery');
        const fleet: Fleet = {
            ...fixtureFleet({ timer: { after: () => () => undefined }, variant: 'unserved' }),
            built: () => true,
            unlisted: (heard) => {
                const value = [
                    { moved: true, name: 'fleet' },
                    { moved: false, name: 'team' },
                ];
                heard({ at: 0, kept: false, kind: 'read', value });
                return () => undefined;
            },
        };
        const result = await component.render(reading(fleet), async (visitor) => {
            await visitor.see(content('Shared sources'));
            await visitor.see(button('Update fleet…'));
        });

        // Then - each with its state, and no act where an update repairs nothing
        const text = result.content.text.replaceAll(/\s+/gu, ' ');
        expect(text).toMatch(/fleet ?Its clone has moved since Spwn read it/u);
        expect(text).toMatch(/team ?It could not be read, so its files are not listed/u);
        expect(text).not.toContain('Update team');
    });
});
