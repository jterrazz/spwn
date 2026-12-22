import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { failing } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { builtAt } from './__setup__/measure.ts';
import { budgetAt } from './__setup__/state.ts';
import type { State, Width } from './__setup__/state.ts';
import { STATES } from './__setup__/states.ts';

// value: each route a states file lists, once, under the smallest budget any of its states gives it at a width.
function budgetOf(route: string, width: Width): number | undefined {
    const budgets = STATES.filter((state) => state.route === route).flatMap((state) =>
        state.budget === undefined ? [] : [budgetAt(state.budget, width)],
    );
    return budgets.length === 0 ? undefined : Math.min(...budgets);
}

const ROUTES = [...new Map(STATES.map((state) => [state.route, state])).values()];

// invariant: every route is checked twice: on the fixture as the demo draws it, and on the fixture answering as the
// invariant: engine does today (`?unserved`: what no engine call serves is unserved), where no demo page exists to
// invariant: measure against, so the v9 checks alone hold it, on the page as it opens, nothing pressed. The self-test
// invariant: page has one source and is checked once.
const SOURCES = [
    ['', ''],
    ['?unserved', ' unserved'],
] as const;

// value: a state on a source that serves less: nothing pressed, and no later answer to wait for.
function unserved({ awaits: _, ...state }: State, asked: string): State {
    return { ...state, press: [], route: `${asked}${state.route}` };
}

const CASES = ROUTES.flatMap((state) =>
    SOURCES.filter(([asked]) => asked === '' || state.route.startsWith('#/')).flatMap(
        ([asked, said]) =>
            (['cr', 'wk'] as const).flatMap((engine) =>
                ([1440, 390] as const).map((width) => ({
                    budget: budgetOf(state.route, width),
                    engine,
                    name: `${state.route === '' ? '(home)' : state.route}${said} ${engine} ${String(width)}`,
                    state: asked === '' ? state : unserved(state, asked),
                    width,
                })),
            ),
    ),
);

afterAll(closed);

async function holdsChecks({ budget, engine, state, width }: (typeof CASES)[number]) {
    const { errors, page } = await opened(await browserOf(engine), width);
    await builtAt(page, await originOf(website), state);
    const failures = await failing(page, { budget, errors });
    await page.context().close();

    expect(failures).toStrictEqual([]);
}

describe('checks', () => {
    test('a route listed twice is checked once', () => {
        // Given - the routes the states list
        const routes = ROUTES.map((state) => state.route);

        // Then - each is checked once
        expect(routes).toHaveLength(new Set(routes).size);
    });

    test.each(CASES)('$name holds the v9 checks', holdsChecks);
});
