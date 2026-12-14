import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { confirmKeys } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened, pressed } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

// invariant: a state that names its keys opens its confirmation by its presses on the built page, the first of them
// invariant: its opener, and keeps ADR-023's keys there at each engine and width it is drawn at.
const CASES = STATES.flatMap((state) =>
    state.keys === undefined || (state.press ?? []).length === 0
        ? []
        : (['cr', 'wk'] as const).flatMap((engine) =>
              state.widths.map((width) => ({
                  engine,
                  keys: state.keys,
                  name: `${state.lot} ${state.id} ${engine} ${String(width)}`,
                  state,
                  width,
              })),
          ),
);

afterAll(closed);

describe('keys', () => {
    test.each(CASES)(
        '$name keeps the keys of its confirmation',
        async ({ engine, keys, state, width }) => {
            // Given - the state's route drawn by the graphite build, nothing pressed yet
            const { page } = await opened(await browserOf(engine), width);
            await builtAt(page, await originOf(website), { ...state, press: [] });
            const named = { exact: true, name: state.press?.[0] ?? '' };

            // When - its confirmation is cancelled by Escape, then confirmed by Enter
            const failures = await confirmKeys(page, {
                done: async () => (await page.locator(keys?.done ?? '').count()) > 0,
                open: async () => {
                    await pressed(page, state);
                },
                opener: page.getByRole('button', named).first(),
                sheet: '[role=alertdialog]',
                typed: keys?.typed,
                verb: keys?.verb ?? '',
            });
            await page.context().close();

            // Then - it keeps ADR-023's keys
            expect(failures).toStrictEqual([]);
        },
    );
});
