import type { Page } from 'playwright';
import { afterAll, describe, expect, test } from 'vitest';

import tauri from '../../../native/tauri.conf.json' with { type: 'json' };
import { website } from '../website.specification.ts';
import { overflows } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

afterAll(closed);

// value: the narrowest the window goes, as its process holds it.
const FLOOR = tauri.app.windows[0]?.minWidth ?? 0;

// value: every page and layer of the window drawn at a desk, as its lot opens it.
const DRAWN = STATES.filter(
    ({ lot, widths }) => lot !== 'foundation' && lot !== 'harness' && widths.includes(1440),
);

// value: the pages as an engine that leaves fields out answers them, with no chart to wait for.
const SPARE = DRAWN.filter(({ press, route }) => press === undefined && route.startsWith('#/')).map(
    ({ awaits: _, ...state }) => ({ ...state, route: `?unserved${state.route}` }),
);

// invariant: the tabs of a machine scroll under arrows of their own, so one past the edge is not lost; a table that
// invariant: scrolls has none, so it holds only when it is drawn whole.
// value: what the window cuts: a control or a title past its edge or wider than its box, or a table wider than its place.
async function cut(page: Page): Promise<string[]> {
    return await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('button, a, input, select, h1, h2')];
        const tables = [...document.querySelectorAll('.tscroll')]
            .filter((one) => one.scrollWidth > one.clientWidth + 1)
            .map((one) => `TABLE ${one.scrollWidth} in ${one.clientWidth}`);
        const past = all
            .filter((one) => one.closest('[role="tablist"]') === null)
            .filter((one) => one.checkVisibility({ opacityProperty: true }))
            .filter((one) => {
                const { height, left, right, width } = one.getBoundingClientRect();
                const outside = left < -1 || right > globalThis.innerWidth + 1;
                const clipped = one.matches('.btn, h1') && one.scrollWidth > one.clientWidth + 1;
                return width > 0 && height > 0 && (outside || clipped);
            })
            .map((one) => `${one.tagName} ${one.textContent.trim()}`);
        return [...tables, ...past];
    });
}

describe.each(['cr', 'wk'] as const)('floor — the narrowest window in %s', (engine) => {
    test.each([
        ...DRAWN.map((state) => ({ name: `${state.lot} ${state.id}`, state })),
        ...SPARE.map((state) => ({ name: `${state.lot} ${state.id} unserved`, state })),
    ])('$name holds', async ({ state }) => {
        // Given - the state in the narrowest window
        const { errors, page } = await opened(await browserOf(engine), 1440);
        await page.setViewportSize({ height: 700, width: FLOOR });
        await builtAt(page, await originOf(website), state);
        const found = { cut: await cut(page), errors, sideways: await overflows(page) };
        await page.context().close();

        // Then - nothing scrolls sideways, and no control or title is cut
        expect(found).toStrictEqual({ cut: [], errors: [], sideways: false });
    });
});
