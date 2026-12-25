import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, windowOn } from './__setup__/drawn.ts';
import { answered, fallen, focusOf, isGone, sheetOn, SHEETS, timed } from './__setup__/raised.ts';

afterAll(closed);

const ANSWERED = SHEETS.filter((one) => one.mute !== true);
const READ = [
    {
        query: 'real&stall=servers.enable',
        route: 'extensions/servers',
        verb: 'Make it a server…',
    },
    { query: 'real&kept=', route: 'machines', verb: 'Start' },
];

describe.each(['cr', 'wk'] as const)('sheets — their keys and their focus in %s', (engine) => {
    test.each(SHEETS)('$name keeps the focus, and Escape closes it', async (asked) => {
        // Given - the sheet, opened as a person opens it
        const page = await windowOn(website, engine, { query: 'real', width: 1440, ...asked });
        const sheet = await sheetOn(page, asked);
        const held = [await focusOf(page)];

        // When - a word of it is clicked, Tab goes round it, then the focus falls out and Escape is pressed
        await sheet.click({ position: { x: 4, y: 4 } });
        held.push(await focusOf(page));
        for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab']) {
            await page.keyboard.press(key);
            held.push(await focusOf(page));
        }
        await fallen(page);
        await page.keyboard.press('Escape');

        // Then - the focus never left it, and it closed
        await expect(isGone(sheet)).resolves.toBe(true);
        expect([...new Set(held)]).toStrictEqual(['inside']);
        await page.context().close();
    });

    test.each(ANSWERED)('$name answers Return wherever the focus is', async (asked) => {
        // Given - the sheet, with what it asks filled in
        const page = await windowOn(website, engine, { query: 'real', width: 1440, ...asked });
        const sheet = await sheetOn(page, asked);
        await asked.filled?.(sheet, page);
        const before = await sheet.textContent();

        // When - the focus falls out of its controls and Return is pressed
        await fallen(page);
        await page.keyboard.press('Enter');

        // Then - it answered; what it became, if it is still open, holds the focus and closes on Escape
        await expect(answered(page, before)).resolves.toBe(true);
        const isOpen = (await sheet.count()) > 0;
        expect(isOpen ? await focusOf(page) : 'inside').toBe('inside');
        await fallen(page);
        await page.keyboard.press('Escape');
        await expect(isGone(sheet)).resolves.toBe(true);
        await page.context().close();
    });

    test.each(READ)(
        'a press of $verb opens its question at once, saying it is read, and Cancel leaves it',
        async ({ query, route, verb }) => {
            // Given - a page whose question needs a reading that does not come
            const page = await windowOn(website, engine, { query, route, width: 1440 });
            const press = page.getByRole('button', { exact: true, name: verb }).first();
            await press.waitFor();

            // When - its verb is pressed
            const took = await timed(page, press);
            const sheet = page.getByRole('alertdialog');
            await sheet.getByText('Reading what it would do…').waitFor({ timeout: 2000 });
            const isOpen = await sheet.locator('.ft button').nth(1).isEnabled();
            await sheet.getByRole('button', { name: 'Cancel' }).click();

            // Then - it opened within what a press waits for, its verb closed, and it left
            await expect(isGone(sheet)).resolves.toBe(true);
            expect(isOpen).toBe(false);
            await expect(took()).resolves.toBeLessThan(100);
            await page.context().close();
        },
    );
});
