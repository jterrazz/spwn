import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed } from './__setup__/drawn.ts';
import { checkedIn, failuresOf, ROUTES } from './__setup__/routes.ts';

afterAll(closed);

describe('checks-cr', () => {
    test('a route listed twice is checked once', () => {
        // Given - the routes the states list
        const routes = ROUTES.map((state) => state.route);

        // Then - each is checked once
        expect(routes).toHaveLength(new Set(routes).size);
    });

    test.each(checkedIn('cr'))('$name holds the v9 checks', async (route) => {
        // Given - the route drawn at its width
        const failures = await failuresOf(website, route);

        // Then - it fails none of them
        expect(failures).toStrictEqual([]);
    });
});
