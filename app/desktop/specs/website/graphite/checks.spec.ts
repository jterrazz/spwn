import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { failing, unbuilt } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import { budgetAt } from './__setup__/state.ts';
import type { Width } from './__setup__/state.ts';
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

// value: what an engine-shaped page still breaks, by its route: the checks it fails, named, and why. A row is held to
// value: exactly these, so a page that is fixed turns its row red until its line is deleted here.
const STILL_FALSE: Readonly<Record<string, readonly [check: string, reason: string][]>> = {
    '?unserved#/overview': [
        [
            'lone',
            'the Command post lists the Machinefiles to spawn from the fields `launch` and `ship`, which library.list does not serve: only "Other…" is left, alone on its row. What the Command post offers then is a design call UI-SPEC does not make (reported by UI-TIDY)',
        ],
    ],
    '?unserved#/overview?calm=1': [
        ['lone', 'the same page as ?unserved#/overview: the calm preview is a fixture of its own'],
    ],
};

const CASES = ROUTES.flatMap((state) =>
    SOURCES.filter(([asked]) => asked === '' || state.route.startsWith('#/')).flatMap(
        ([asked, said]) =>
            (['cr', 'wk'] as const).flatMap((engine) =>
                ([1440, 390] as const).map((width) => ({
                    budget: budgetOf(state.route, width),
                    engine,
                    name: `${state.route === '' ? '(home)' : state.route}${said} ${engine} ${String(width)}`,
                    state:
                        asked === ''
                            ? state
                            : { ...state, press: [], route: `${asked}${state.route}` },
                    width,
                })),
            ),
    ),
);

afterAll(closed);

describe('checks', () => {
    test('a route listed twice is checked once', () => {
        // Given - the routes the states list
        const routes = ROUTES.map((state) => state.route);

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

        const known = (STILL_FALSE[state.route] ?? []).map(([check]) => check);
        const named = failures.map((failure) => failure.split(':')[0] ?? failure);

        // Then - it holds every v9 check, but those listed as still false for its engine-shaped route
        expect([
            ...failures.filter((_, at) => !known.includes(named[at] ?? '')),
            ...known
                .filter((check) => !named.includes(check))
                .map((check) => `still false no more: ${check}`),
        ]).toStrictEqual([]);
    });
});
