import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { boxOf, closed, gone, shown, textIn, visible, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

type Page = Awaited<ReturnType<typeof windowOn>>;

// value: the name a draft is given, the folder picked by hand, and the button that writes.
const named = async (page: Page, name: string): Promise<void> => {
    await page.getByLabel('Draft name').fill(name);
};
const asked = async (page: Page): Promise<void> => {
    await page.locator('.st-card').getByRole('button', { name: 'Save to a folder' }).press('Enter');
};
const save = (page: Page) =>
    page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true });
const calls = async (page: Page): Promise<string | undefined> =>
    await page.evaluate(() => document.documentElement.dataset.asked);
const toTeam = async (page: Page): Promise<void> => {
    await page.getByRole('dialog').getByLabel('Folder').selectOption('machines');
};

describe.each(['cr', 'wk'] as const)('saving — a draft becomes a Machinefile in %s', (engine) => {
    const editor = async (saving: string, folders = 'own', width = 1440) =>
        await windowOn(website, engine, {
            query: `real&store&folders=${folders}&saving=${saving}`,
            route: 'compose',
            width,
        });

    test('everything the file will hold and give is read before it is written, and its page then opens', async () => {
        // Given - a draft, and no folder but one's own
        const page = await editor('ok');
        await named(page, 'sketch');

        // When - it is saved by the keyboard alone
        await asked(page);
        await shown(page, '.st-says');
        const choices = await page.locator('.st-into select').count();
        const plan = await visible(page.locator('.st-preview'));
        const lines = await page.locator('.st-text li').allInnerTexts();
        const before = await calls(page);
        await save(page).press('Enter');
        await gone(page, '[role="dialog"], dialog');
        await textIn(page, ['main h1', /./u]);

        // Then - the plan named the file, its whole text and what it gives, and the very same was written once
        expect(plan).toContain('sketch.yaml');
        expect(plan).toContain('Look at your machines.');
        expect([choices, lines[0], before]).toStrictEqual([0, 'kind: machinefile', 'plan sketch;']);
        await expect(calls(page)).resolves.toMatch(/^[^w]*write sketch;$/u);
        expect(decodeURIComponent(page.url())).toContain('library/@yours/sketch');
        await page.context().close();
    });

    test('a folder a person opened can be chosen, and the draft leaves the shelf once it is saved', async () => {
        // Given - a kept draft and a second folder
        const page = await editor('ok', 'two');
        await named(page, 'sketch');
        await page.getByRole('button', { name: 'Save draft' }).click();
        await textIn(page, ['.st-card [role="status"]', 'Kept on this Mac.']);

        // When - it is saved to that folder
        await asked(page);
        await toTeam(page);
        await textIn(page, ['.st-where', 'Projects/machines']);
        await save(page).click();
        await gone(page, 'dialog');
        await page.evaluate(() => {
            location.hash = '#/build';
        });

        // Then - only the file is left
        await textIn(page, ['main', 'No drafts yet']);
        await expect(calls(page)).resolves.toContain('write @machines/sketch;');
        await page.context().close();
    });

    test('a name already taken is said beside it, and another name is checked anew', async () => {
        // Given - a folder that holds a file of this name
        const page = await editor('taken');
        await named(page, 'sketch');
        await asked(page);
        await shown(page, '.st-into [role="alert"]');
        const held = await save(page).isDisabled();

        // When - another name is typed
        const name = page.getByRole('dialog').getByLabel('Name');
        const marked = await name.getAttribute('aria-invalid');
        await name.fill('sketch-two');
        await textIn(page, ['.st-where', 'sketch-two.yaml']);

        // Then - it can be written
        expect([held, marked]).toStrictEqual([true, 'true']);
        await expect(page.locator('.st-into [role="alert"]').count()).resolves.toBe(0);
        await expect(save(page).isEnabled()).resolves.toBe(true);
        await page.context().close();
    });

    test.each([
        ['gone', /folder/iu],
        ['locked', /folder/iu],
    ])(
        'a folder that is %s is said beside it, and one own folder still takes the draft',
        async (saving, said) => {
            // Given - a folder that takes nothing
            const page = await editor(saving, 'two');
            await asked(page);
            await toTeam(page);
            await shown(page, '.st-into [role="alert"]');
            const why = await visible(page.locator('.st-into [role="alert"]'));
            const held = await save(page).isDisabled();

            // When - one's own folder is picked again
            await page.getByRole('dialog').getByLabel('Folder').selectOption('yours');
            await shown(page, '.st-says');

            // Then - nothing else stands in the way
            expect(why).toMatch(said);
            expect(held).toBe(true);
            await expect(save(page).isEnabled()).resolves.toBe(true);
            await page.context().close();
        },
    );

    test('a text that is not valid shows the line to change', async () => {
        // Given - a text the engine refuses at its third line
        const page = await editor('invalid');

        // When - it is asked
        await asked(page);
        await shown(page, '.st-preview [role="alert"]');

        // Then - that line alone is marked, and nothing can be written
        await expect(
            page
                .locator('.st-text li')
                .evaluateAll((all) =>
                    all.flatMap((one, at) => (one.ariaCurrent === 'true' ? [at + 1] : [])),
                ),
        ).resolves.toStrictEqual([3]);
        await expect(save(page).isDisabled()).resolves.toBe(true);
        await page.context().close();
    });

    test('a file that comes to something else since it was read is shown again, and asks a second press', async () => {
        // Given - a plan that no longer holds as it is written
        const page = await editor('moved');
        await named(page, 'sketch');
        await asked(page);
        await shown(page, '.st-says');

        // When - it is pressed once
        await save(page).press('Enter');
        await textIn(page, [
            '.st-preview [role="status"]',
            'Something changed since you read this.',
        ]);
        await shown(page, '.st-says');
        const again = await visible(page.locator('.st-says'));
        const once = await calls(page);
        const focus = await page.evaluate(() => document.activeElement?.className);
        await save(page).press('Enter');
        await gone(page, 'dialog');

        // Then - the new words were on the screen, under the keyboard, before the second writing
        expect(again).toContain('Start and stop your other machines');
        expect(once?.match(/write/gu)).toHaveLength(1);
        expect(focus).toBe('st-preview');
        await expect(calls(page)).resolves.toMatch(/write sketch;plan sketch;write sketch;$/u);
        await page.context().close();
    });

    test('a file that could not be written says so, and its draft is still there', async () => {
        // Given - a disk with no room
        const page = await editor('full');
        await named(page, 'sketch');
        await asked(page);
        await shown(page, '.st-says');

        // When - it is written, then the question is left
        await save(page).click();
        await shown(page, '.st-into [role="alert"]');
        await page.keyboard.press('Escape');
        await gone(page, 'dialog');
        const focus = await page.evaluate(() => document.activeElement?.textContent);

        // Then - the editor still holds it, and the keyboard is where it was
        await expect(page.getByLabel('Draft name').inputValue()).resolves.toBe('sketch');
        expect(focus).toBe('Save to a folder');
        await page.context().close();
    });

    test('a draft nobody saved is offered again after a restart, until it is thrown away', async () => {
        // Given - a draft left as the app quits
        const page = await editor('ok');
        await named(page, 'sketch');
        await page.reload();
        await page
            .getByRole('navigation', { name: 'Breadcrumb' })
            .getByText('Machinefiles', { exact: true })
            .click();
        await shown(page, 'button[aria-label="Delete the draft left open"]');
        await page.getByRole('button', { name: 'Resume draft' }).click();
        const name = await page.getByLabel('Draft name').inputValue();

        // When - it is deleted from the shelf
        await page
            .getByRole('navigation', { name: 'Breadcrumb' })
            .getByText('Machinefiles', { exact: true })
            .click();
        await page.getByRole('button', { name: 'Delete the draft left open' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
        await textIn(page, ['main', 'No drafts yet']);
        await page.reload();
        await textIn(page, ['main', 'No drafts yet']);

        // Then - it came back once, and is gone for good
        expect(name).toBe('sketch');
        await page.context().close();
    });

    test.each(['ok', 'moved', 'unfound'])(
        'a small window shows what the machines may do above its buttons (%s)',
        async (saving) => {
            // Given - a window of 900 by 600
            const page = await editor(saving, 'two', 900);
            await page.setViewportSize({ height: 600, width: 900 });

            // When - the plan is there, read a second time when something changed
            await asked(page);
            await shown(page, '.st-says');
            if (saving === 'moved') {
                await save(page).click();
                await textIn(page, ['.st-says', 'Protected from deletion']);
            }

            // Then - the button is inside the window, and only what comes after the powers scrolls under it
            const box = await boxOf(page.locator('dialog .st-acts'));
            const scrolls = await page
                .locator('.st-preview')
                .evaluate((one) => one.scrollHeight > one.clientHeight);
            const judged = await boxOf(
                page.locator('.st-says > div').nth(saving === 'moved' ? 1 : 0),
            );
            const preview = await boxOf(page.locator('.st-preview'));
            expect(box.y + box.height).toBeLessThanOrEqual(600);
            expect(judged.height).toBeGreaterThan(0);
            expect(judged.y + judged.height).toBeLessThanOrEqual(preview.y + preview.height);
            expect(scrolls).toBe(true);
            await page.context().close();
        },
    );
});
