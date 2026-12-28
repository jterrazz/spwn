import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, shown, windowOn } from './__setup__/drawn.ts';
import { asks, countOf, heldBy, left, unfocusing } from './__setup__/raised.ts';

afterAll(closed);

const ROUTE = 'overview/rules';

// value: whose rules are listed: only there does the proof build draw controls that hold a value of the engine. The ones
// value: of Settings and of Servers open for the Mac's own app alone.
const LISTS: readonly { readonly machine?: string; readonly of: string }[] = [
    { of: 'all machines' },
    ...['dev', 'ios-build', 'books'].map((machine) => ({ machine, of: machine })),
];

describe.each(['cr', 'wk'] as const)('held — what a control shows in %s', (engine) => {
    test.each(LISTS)(
        'every rule of $of shows what the engine holds once its question is left or refused, and asks again',
        async ({ machine }) => {
            // Given - the page with its controls, on an engine that refuses every act
            const page = await windowOn(website, engine, {
                query: 'real',
                route: ROUTE,
                width: 1440,
            });
            if (machine !== undefined) {
                await page.getByLabel('Rules for').selectOption(machine);
                await shown(page, '.rrow select');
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

            // Then - there were some, none kept a value the engine does not hold, nor lost its question
            expect(count).toBeGreaterThan(0);
            expect(wrong).toStrictEqual([]);
        },
    );
});
