import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../graphite.specification.ts';
import { failing, unbuilt } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

// value: each route a states file lists, once, under the smallest budget any of its states gives it.
function budgetOf(route: string): number | undefined {
    const budgets = STATES.filter((state) => state.route === route).flatMap((state) =>
        state.budget === undefined ? [] : [state.budget],
    );
    return budgets.length === 0 ? undefined : Math.min(...budgets);
}

const ROUTES = [...new Map(STATES.map((state) => [state.route, state])).values()].map((state) => ({
    budget: budgetOf(state.route),
    state,
}));

const CASES = ROUTES.flatMap((route) =>
    (['cr', 'wk'] as const).flatMap((engine) =>
        ([1440, 390] as const).map((width) => ({
            ...route,
            engine,
            name: `${route.state.route === '' ? '(home)' : route.state.route} ${engine} ${String(width)}`,
            width,
        })),
    ),
);

afterAll(closed);

describe('checks', () => {
    test('a route listed twice is checked once', () => {
        // Given - the routes the states list
        const routes = ROUTES.map(({ state }) => state.route);

        // Then - each is checked once
        expect(routes).toHaveLength(new Set(routes).size);
    });

    test.each(CASES)('$name holds the v9 checks', async ({ budget, engine, state, width }) => {
        // Given - the route drawn by the graphite build
        const { errors, page } = await opened(await browserOf(engine), width);
        await builtAt(page, await originOf(website), state);
        const skipped = await unbuilt(page);
        const failures = skipped ? [] : await failing(page, { budget, errors });
        await page.context().close();

        // Then - an h1, no error, no generic Mac, nothing sideways, no lone card, its words in budget
        expect(failures).toStrictEqual([]);
    });
});
