import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { words } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { builtAt } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

// invariant: a state that counts the words of a layer drawn beside the frame (a confirmation, a sheet) opens it by its
// invariant: presses on the built page, throws and prints no error, and shows no more words there than it allows, at
// invariant: each engine and width it is drawn at; a page's own budget stays the checks'.
const CASES = STATES.flatMap((state) =>
    state.counted === undefined
        ? []
        : (['cr', 'wk'] as const).flatMap((engine) =>
              state.widths.map((width) => ({
                  counted: state.counted,
                  engine,
                  name: `${state.lot} ${state.id} ${engine} ${String(width)}`,
                  state,
                  width,
              })),
          ),
);

afterAll(closed);

describe('layers', () => {
    test.each(CASES)(
        '$name shows its words in budget',
        async ({ counted, engine, state, width }) => {
            // Given - the state drawn by the proof build, its layer opened
            const { errors, page } = await opened(await browserOf(engine), width);
            await builtAt(page, await originOf(website), state);
            const drawn = await page.locator(counted?.inside ?? '').count();
            const count = await words(page, counted?.inside, counted?.skip);
            await page.context().close();

            // Then - the layer is drawn, with no error and no more words than it allows
            expect(drawn).toBeGreaterThan(0);
            expect(errors).toStrictEqual([]);
            expect(count).toBeLessThanOrEqual(counted?.most ?? 0);
        },
    );
});
