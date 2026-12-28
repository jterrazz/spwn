import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, shown, windowOn } from './__setup__/drawn.ts';
import { asks, countOf, heldBy, left, unfocusing } from './__setup__/raised.ts';

afterAll(closed);

const RULES = 'overview/rules';

// value: every page with a control that holds a value of the engine, and what its list of machines is set to first.
const PAGES: readonly { readonly machine?: string; readonly route: string }[] = [
    { route: RULES },
    { machine: 'dev', route: RULES },
    { route: 'settings' },
    { route: 'extensions' },
    { route: 'machine/this-mac/awake' },
    { route: 'machine/this-mac/servers' },
    { route: 'machine/dev/overview' },
];

describe.each(['cr', 'wk'] as const)('held — what a control shows in %s', (engine) => {
    test.each(PAGES)(
        'every control of $route $machine shows what the engine holds once its question is left or refused, and asks again',
        async ({ machine, route }) => {
            // Given - the page with its controls, on an engine that refuses every act
            const page = await windowOn(website, engine, { query: 'real', route, width: 1440 });
            if (machine !== undefined) {
                await page.getByLabel('Rules for').selectOption(machine);
                await shown(page, '.rrow select');
            }
            // invariant: the title is drawn before the rules are read: counted then, no control would be used.
            if (route === RULES) {
                await shown(page, '.rrow :is(.swt, select)');
            }
            await unfocusing(page);
            const count = await countOf(page);

            // When - each is used three times in a row: cancelled, refused, then cancelled again
            const wrong: string[] = [];
            for (let at = 0; at < count; at += 1) {
                const before = await heldBy(page, at);
                for (const by of ['Cancel', 'yes', 'Cancel'] as const) {
                    if (!(await asks(page, at))) {
                        wrong.push(`${String(at)}: no question before ${by}`);
                        continue;
                    }
                    await left(page, by);
                    const now = await heldBy(page, at);
                    if (now !== before) {
                        wrong.push(`${String(at)}: ${now} after ${by}, held ${before}`);
                    }
                }
            }
            await page.context().close();

            // Then - none kept a value the engine does not hold, nor lost its question
            expect(wrong).toStrictEqual([]);
        },
    );
});
