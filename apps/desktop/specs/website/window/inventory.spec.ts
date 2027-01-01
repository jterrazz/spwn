import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, shown, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

describe('inventory', () => {
    test.each(['cr', 'wk'] as const)(
        'keeps names readable beside an open sidebar in %s',
        async (engine) => {
            // Given - the sidebar stays open when a desktop window gets narrower
            const page = await windowOn(website, engine, {
                query: 'real&store&appearance=day',
                route: 'machines',
                width: 1440,
            });
            await shown(page, '.kid .sp-file-ref');

            // When - the same machines move from columns to compact rows
            const layouts = [];
            for (const width of [1440, 760, 390]) {
                await page.setViewportSize({ height: 900, width });
                const layout = await page
                    .locator('.kid .nbtn:has(.sp-file-ref)')
                    .first()
                    .evaluate((button) => {
                        const name = button.querySelector('.nm')?.getBoundingClientRect();
                        const file = button.querySelector('.sp-file-ref')?.getBoundingClientRect();
                        const table = button.closest('.tscroll');
                        return {
                            fits: table !== null && table.scrollWidth <= table.clientWidth + 1,
                            readable: name !== undefined && name.width >= 24,
                            stacked:
                                name !== undefined &&
                                file !== undefined &&
                                name.bottom <= file.top + 1,
                        };
                    });
                layouts.push(layout);
            }
            await page.context().close();

            // Then - the label has room for a word and the Machinefile sits below it
            expect(layouts).toStrictEqual(
                Array.from({ length: 3 }, () => ({ fits: true, readable: true, stacked: true })),
            );
        },
    );
});
