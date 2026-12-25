import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed } from './__setup__/drawn.ts';
import { checkedIn, failuresOf } from './__setup__/routes.ts';

afterAll(closed);

describe('checks-wk', () => {
    test.each(checkedIn('wk'))('$name holds the v9 checks', async (route) => {
        // Given - the route drawn at its width
        const failures = await failuresOf(website, route);

        // Then - it fails none of them
        expect(failures).toStrictEqual([]);
    });
});
