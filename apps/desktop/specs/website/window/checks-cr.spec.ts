import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed } from './__setup__/drawn.ts';
import { checkedIn, failuresOf } from './__setup__/routes.ts';
import { STATES } from './__setup__/states.ts';

afterAll(closed);

describe('checks-cr', () => {
    test('plans both widths in each browser for every distinct address', () => {
        // Given - each page in the state files, with a second source for app routes
        const routes = [...new Set(STATES.map(({ route }) => route))];
        const unserved = routes
            .filter((route) => route.startsWith('#/'))
            .map((route) => `?unserved${route}`);

        // When - collect the actual visits scheduled by the two suites
        const visits = [...checkedIn('cr'), ...checkedIn('wk')].map(
            ({ engine, state, width }) => `${state.route} ${engine} ${String(width)}`,
        );

        // Then - every address gets one phone and one desktop visit per browser
        const expected = [...routes, ...unserved].flatMap((route) => [
            `${route} cr 390`,
            `${route} cr 1440`,
            `${route} wk 390`,
            `${route} wk 1440`,
        ]);
        expect(routes).toContain('#/overview');
        expect(visits.toSorted()).toStrictEqual(expected.toSorted());
    });

    test.each(checkedIn('cr'))('$name holds the v9 checks', async (route) => {
        // Given - the route drawn at its width
        const failures = await failuresOf(website, route);

        // Then - it fails none of them
        expect(failures).toStrictEqual([]);
    });
});
