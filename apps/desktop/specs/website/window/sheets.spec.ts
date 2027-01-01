import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, whole, windowOn } from './__setup__/drawn.ts';
import {
    answered,
    fallen,
    focusOf,
    heldPresses,
    isGone,
    keptDown,
    lit,
    openedSoon,
    sheetOn,
    SHEETS,
    stood,
} from './__setup__/raised.ts';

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
        await sheet.click({ position: { x: 14, y: 14 } });
        held.push(await focusOf(page));
        for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab']) {
            await page.keyboard.press(key);
            held.push(await focusOf(page));
        }
        await fallen(page);
        await page.keyboard.press('Escape');

        // Then - the focus never left it, and it closed
        await expect(isGone(page)).resolves.toBe(true);
        expect([...new Set(held)]).toStrictEqual(['inside']);
        await page.context().close();
    });

    test.each(ANSWERED)('$name answers Return wherever the focus is', async (asked) => {
        // Given - the sheet, with what it asks filled in
        const page = await windowOn(website, engine, { query: 'real', width: 1440, ...asked });
        const sheet = await sheetOn(page, asked);
        await asked.filled?.(sheet, page);
        const before = await sheet.textContent();

        // When - it is read, the focus falls out of its controls and Return is pressed
        await stood(page);
        await fallen(page);
        await page.keyboard.press('Enter');

        // Then - it answered; what it became, if it is still open, holds the focus and closes on Escape
        await expect(answered(page, before)).resolves.toBe(true);
        const isOpen = (await sheet.count()) > 0;
        expect(isOpen ? await focusOf(page) : 'inside').toBe('inside');
        await fallen(page);
        await page.keyboard.press('Escape');
        await expect(isGone(page)).resolves.toBe(true);
        await page.context().close();
    });

    test('the Return that opened a stop never answers it, kept down or pressed twice', async () => {
        // Given - a machine that runs
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'machine/dev/overview',
            width: 1440,
        });

        // When - Return opens its stop from the palette and stays down, then opens it again and is pressed twice at once
        const kept = await keptDown(page, 'Stop dev');
        await page.keyboard.press('Escape');
        await expect(isGone(page)).resolves.toBe(true);
        const released = await heldPresses(page);
        await sheetOn(page, { chosen: 'Stop dev', name: 'a question', route: '' });
        await page.keyboard.press('Enter');
        const twice = await page.locator('#ovl [role=alertdialog]').isVisible();
        await released();

        // Then - it was still asked both times, and a Return pressed once it was read answers it
        expect([kept, twice]).toStrictEqual([true, true]);
        await stood(page);
        await page.keyboard.press('Enter');
        await expect(isGone(page)).resolves.toBe(true);
        await page.context().close();
    });

    test('the command of a question is read whole, its last words included', async () => {
        // Given - a question whose command is longer than the sheet is wide
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'machine/dev/overview',
            width: 1440,
        });
        const sheet = await sheetOn(page, { chosen: 'Stop dev', name: 'a question', route: '' });
        const command = sheet.locator('.cmdline code');

        // When - it names a machine of a long name and the words that take back a yes
        await command.evaluate((code) => {
            const raised = code.closest<HTMLElement>('.sheet');
            if (raised !== null) {
                raised.dataset.whole = 'true';
            }
            code.textContent =
                'spwn servers disable --on domekitchen-linux-of-the-whole-design-team --by-file --yes';
        });

        // Then - nothing of it is cut
        await expect(whole(command)).resolves.toBe(true);
        await page.context().close();
    });

    test.each(READ)(
        'a press of $verb opens its question at once, saying it is read, and Cancel leaves it',
        async ({ query, route, verb }) => {
            // Given - a page whose question needs a reading that does not come
            const page = await windowOn(website, engine, { query, route, width: 1440 });
            const press = page.getByRole('button', { exact: true, name: verb }).first();

            // When - its verb is pressed
            const isEarly = await openedSoon(page, press);
            const sheet = page.getByRole('alertdialog');
            const isOpen = await sheet.locator('.ft button').nth(1).isEnabled();
            const drawn = await lit(page);
            await sheet.getByRole('button', { name: 'Cancel' }).click();

            // Then - it opened with no answer of the engine and no sooner than it should, its verb closed and dim, and it left
            await expect(isGone(page)).resolves.toBe(true);
            expect([isEarly, isOpen, ...drawn]).toStrictEqual([false, false, false, false]);
            await page.context().close();
        },
    );
});
