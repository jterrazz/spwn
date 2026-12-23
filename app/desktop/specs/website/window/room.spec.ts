import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { overflows } from './__setup__/checks.ts';
import { boxOf, closed, shown, still, visible, whole, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

const LONG = 'tmp-desktop1-build-of-the-whole-design-team';

describe.each(['cr', 'wk'] as const)('room — what gives way in %s', (engine) => {
    test('the actions of a machine drop below before its name is cut', async () => {
        // Given - a machine at 900, first under its short name, then under a long one
        const route = 'machine/tmp-desktop1-build/overview';
        const page = await windowOn(website, engine, { query: 'drawn', route, width: 900 });
        const name = page.locator('.mh h1');
        const acts = page.locator('.mh .acts');
        const short = await whole(name);
        await name.evaluate((element, long) => {
            element.textContent = long;
        }, LONG);
        const [under, below] = [await boxOf(name), await boxOf(acts)];

        // Then - the name is whole both times, and the actions stand under the long one
        expect([short, await whole(name)]).toStrictEqual([true, true]);
        expect(below.y).toBeGreaterThanOrEqual(under.y + under.height);
        await page.context().close();
    });

    test('the sentence of a need opens in its own row and hides no other', async () => {
        // Given - the needs of the Command post
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'overview',
            width: 900,
        });
        const rows = page.locator('.row.need');
        const verb = rows.first().locator('.btn').last();
        const before = await boxOf(verb);
        const at = await boxOf(rows.nth(1));

        // When - the pointer passes over the first, then rests on it until its sentence is open
        await rows.first().hover();
        const passing = await boxOf(rows.nth(1));
        await still(page);
        const [tip, next, after] = [
            await boxOf(rows.first().locator('.tip')),
            await boxOf(rows.nth(1)),
            await boxOf(verb),
        ];

        // Then - passing moves nothing; open, it ends above the next row, and the button has not moved
        expect(passing.y).toBe(at.y);
        expect(tip.height).toBeGreaterThan(0);
        expect(tip.y + tip.height).toBeLessThanOrEqual(next.y + 1);
        expect(after.y).toBe(before.y);
        await page.context().close();
    });

    test('a device card keeps its figure on the line of a long name, and one away is a line', async () => {
        // Given - the devices of the Command post, the first under a long name
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'overview',
            width: 900,
        });
        const [here, away] = [page.locator('.capc').first(), page.locator('.capc.stale')];
        await here.locator('.hd b').evaluate((element, long) => {
            element.textContent = long;
        }, LONG);
        const [name, figure] = [
            await boxOf(here.locator('.hd b')),
            await boxOf(here.locator('.mono')),
        ];
        const [card, head] = [await boxOf(away), await boxOf(away.locator('.hd'))];

        // Then - the figure is beside the name, and the card away is no taller than its line
        expect(figure.x).toBeGreaterThanOrEqual(name.x + name.width);
        expect(Math.abs(figure.y + figure.height / 2 - (name.y + name.height / 2))).toBeLessThan(4);
        expect(card.height).toBeLessThanOrEqual(head.height + 33);
        await page.context().close();
    });

    test.each([
        ['machines', 1440],
        ['machines', 900],
        ['overview', 900],
    ] as const)('twenty machines fit %s at %i', async (route, width) => {
        // Given - a fleet of twenty machines
        const page = await windowOn(website, engine, { query: 'drawn&crowd', route, width });
        const row =
            route === 'machines' ? 'main tbody .nbtn' : '#nav button, #nav a, #nav [role="link"]';

        // Then - the twentieth has its row, and nothing scrolls sideways
        await shown(page, row, 19);
        await expect(overflows(page)).resolves.toBe(false);
        await page.context().close();
    });

    test('a device nothing was read for is a card of one line', async () => {
        // Given - the devices of the Command post, of which the engine reads the first alone
        const page = await windowOn(website, engine, {
            query: 'unserved',
            route: 'overview',
            width: 1440,
        });
        const bare = page.locator('.capc').nth(1);
        const [card, head] = [await boxOf(bare), await boxOf(bare.locator('.hd'))];

        // Then - no empty line under its name
        expect(card.height).toBeLessThanOrEqual(head.height + 33);
        await page.context().close();
    });

    test('on a phone no gauge of a machine moves with what another one lacks', async () => {
        // Given - twenty machines, most without a result of their checks, some with nothing measured at all
        const page = await windowOn(website, engine, {
            query: 'drawn&crowd',
            route: 'machines',
            width: 390,
        });
        await shown(page, 'main tbody .nbtn', 19);
        const gauges = await page.locator('main tbody tr').evaluateAll((rows) =>
            rows.map((row) =>
                [...row.querySelectorAll('.pmt')].map((one) => {
                    const { left, right } = one.getBoundingClientRect();
                    return [Math.round(left), Math.round(right)];
                }),
            ),
        );
        const measured = gauges.filter((row) => row.length === 3);
        const bare = gauges.filter((row) => row.length !== 3);
        const [first, , last] = measured[0] ?? [];
        const copy = page.locator('main tbody tr', { hasText: 'development-linux-02' });

        // Then - measured rows share three places, a bare one has one mark in their room, and a copy reads as its model
        expect(new Set(measured.map((row) => row.join(', '))).size).toBe(1);
        expect(bare.length).toBeGreaterThan(0);
        expect(bare).toStrictEqual(bare.map(() => [[first?.[0], last?.[1]]]));
        await expect(visible(copy)).resolves.not.toMatch(/\b0%/u);
        await page.context().close();
    });
});
