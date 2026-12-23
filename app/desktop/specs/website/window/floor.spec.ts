import { afterAll, describe, expect, test } from 'vitest';

import tauri from '../../../native/tauri.conf.json' with { type: 'json' };
import { website } from '../website.specification.ts';
import { cut, overflows, unreached, unseen } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

afterAll(closed);

// value: the smallest the window goes, as its process holds it.
const [{ minHeight: height, minWidth: width } = { minHeight: 0, minWidth: 0 }] = tauri.app.windows;

// value: every page and layer of the window drawn at a desk, as its lot opens it.
const DRAWN = STATES.filter(
    ({ lot, widths }) => lot !== 'foundation' && lot !== 'harness' && widths.includes(1440),
);

// value: the pages as an engine that leaves fields out answers them, with no chart to wait for.
const SPARE = DRAWN.filter(({ press, route }) => press === undefined && route.startsWith('#/')).map(
    ({ awaits: _, ...state }) => ({ ...state, route: `?unserved${state.route}` }),
);

describe.each(['cr', 'wk'] as const)('floor — the smallest window in %s', (engine) => {
    test.each([
        ...DRAWN.map((state) => ({ name: `${state.lot} ${state.id}`, state })),
        ...SPARE.map((state) => ({ name: `${state.lot} ${state.id} unserved`, state })),
    ])('$name holds', async ({ state }) => {
        // Given - the state in the smallest window, gone through by Tab before anything scrolls it
        const { errors, page } = await opened(await browserOf(engine), 1440);
        await page.setViewportSize({ height, width });
        await builtAt(page, await originOf(website), state);
        const tabbed = await unseen(page);
        const found = {
            cut: await cut(page),
            errors,
            sideways: await overflows(page),
            unreached: await unreached(page),
            unseen: tabbed,
        };
        await page.context().close();

        // Then - nothing scrolls sideways, no control or title is cut, and every control can be pressed, by a pointer or by Tab
        expect(found).toStrictEqual({
            cut: [],
            errors: [],
            sideways: false,
            unreached: [],
            unseen: [],
        });
    });
});
