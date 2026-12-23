import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { confirmKeys } from './__setup__/checks.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { builtAt, pressed } from './__setup__/measure.ts';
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

const CLOSED = STATES.filter((state) => state.lot === 'overlays' && state.id === 'rebuild').flatMap(
    (state) =>
        (['cr', 'wk'] as const).flatMap((engine) =>
            state.widths.map((width) => ({ engine, state, width })),
        ),
);

afterAll(closed);

describe('keys', () => {
    test.each(CLOSED)(
        'rebuild cannot open a sheet with click or Enter on $engine $width',
        async ({ engine, state, width }) => {
            // Given - the menu on a reachable machine
            const { page } = await opened(await browserOf(engine), width);
            await builtAt(page, await originOf(website), state);
            const reason = 'rebuild is not available yet: it needs identity-bound hypervisor ports';
            const item = page.getByRole('menuitem', { name: /Rebuild from its Machinefile/u });
            const disabled = await item.isDisabled();
            const text = await item.textContent();
            await item.evaluate((element) => {
                if (element instanceof HTMLButtonElement) {
                    element.click();
                }
            });
            const menu = await page.getByRole('menu').isVisible();
            await page.keyboard.press('Escape');
            await page
                .getByRole('button', { name: 'Find or do (⌘K)', exact: true })
                .first()
                .click();
            await page.getByRole('combobox').fill('rebuild development-macos');
            const match = page.getByRole('option', { name: /Rebuild development-macos/u });
            const blocked = await match.isDisabled();
            const footer = await page.getByRole('dialog').getByRole('status').textContent();
            await page.keyboard.press('Enter');
            await page.keyboard.press('Meta+Enter');
            const still = await match.isVisible();
            const sheets = await page.getByRole('alertdialog').count();
            await page.context().close();
            // Then - the denial stays visible and no confirmation is offered
            expect(text).toContain(reason);
            expect(footer).toBe(reason);
            expect([disabled, menu, blocked, still, sheets]).toStrictEqual([
                true,
                true,
                true,
                true,
                0,
            ]);
        },
    );

    test.each(CASES)(
        '$name keeps the keys of its confirmation',
        async ({ engine, keys, state, width }) => {
            // Given - the state's route drawn by the proof build, nothing pressed yet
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
