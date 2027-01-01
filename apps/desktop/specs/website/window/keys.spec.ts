import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { confirmKeys } from './__setup__/confirmed.ts';
import { browserOf, closed } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { builtAt, pressed } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';
import { stepped } from './__setup__/stepped.ts';

// invariant: a state that names its keys opens its confirmation by its presses on the built page, the first of them
// invariant: its opener, and keeps the keys of a confirmation there at each engine and width it is drawn at.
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
            const step = stepped();
            const browser = await step('start the browser', async () => await browserOf(engine));
            const { page } = await step('open a page', async () => await opened(browser, width));
            await step('draw the page and its menu', async () => {
                await builtAt(page, website.origin, state);
            });
            const reason = 'Not available yet.';
            const item = page.getByRole('menuitem', { name: /Rebuild from its Machinefile/u });
            const disabled = await step('read the row', async () => await item.isDisabled());
            const text = await step('read its words', async () => await item.textContent());
            await step('click the row', async () => {
                await item.evaluate((element) => {
                    if (element instanceof HTMLButtonElement) {
                        element.click();
                    }
                });
            });
            const shown = page.getByRole('menu');
            const menu = await step('see the menu', async () => await shown.isVisible());
            await step('press Escape', async () => {
                await page.keyboard.press('Escape');
            });
            await step('open the search', async () => {
                await page.getByRole('button', { exact: true, name: 'Search' }).click();
            });
            await step('type the search', async () => {
                const field = page.getByRole('combobox', { name: 'Find or do' });
                await field.fill('rebuild domekitchen-macos');
            });
            const match = page.getByRole('option', { name: /Rebuild domekitchen-macos/u });
            const blocked = await step('read the match', async () => await match.isDisabled());
            const status = page.getByRole('dialog').getByRole('status');
            const footer = await step('read the reason', async () => await status.textContent());
            await step('press Enter', async () => {
                await page.keyboard.press('Enter');
            });
            await step('press Meta+Enter', async () => {
                await page.keyboard.press('Meta+Enter');
            });
            const [still, sheets] = await step('read what is left', async () => [
                await match.isVisible(),
                await page.getByRole('alertdialog').count(),
            ]);
            // invariant: its picture, taken first, gives up by itself in half the time of a step.
            await step('close the page', async () => {
                await page.context().close();
            });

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
            await builtAt(page, website.origin, { ...state, press: [] });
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

            // Then - it keeps the keys of a confirmation
            expect(failures).toStrictEqual([]);
        },
    );
});
