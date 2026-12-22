import type { Locator } from 'playwright';
import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { overflows } from './__setup__/checks.ts';
import { closed, shown, still, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

const LONG = 'tmp-desktop1-build-of-the-whole-design-team';

async function boxOf(item: Locator) {
    const box = await item.boundingBox();
    return box ?? { height: 0, width: 0, x: 0, y: 0 };
}

const whole = async (item: Locator): Promise<boolean> =>
    await item.evaluate((element) => element.scrollWidth <= element.clientWidth);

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

        // When - the first is hovered until its sentence is open
        await rows.first().hover();
        await still(page);
        const [tip, next, after] = [
            await boxOf(rows.first().locator('.tip')),
            await boxOf(rows.nth(1)),
            await boxOf(verb),
        ];

        // Then - it ends above the next row, and the button has not moved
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
});
