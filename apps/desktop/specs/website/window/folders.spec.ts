import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, textIn, visible, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

describe.each(['cr', 'wk'] as const)('folders — the Machinefiles of the person in %s', (engine) => {
    const staged = async (folders: string) =>
        await windowOn(website, engine, {
            query: `real&folders=${folders}`,
            route: 'build',
            width: 1440,
        });

    test('a folder chosen in the panel is listed, and an edit made elsewhere shows without a click', async () => {
        // Given - the person's own folder alone, and empty
        const page = await staged('own');
        await textIn(page, ['main', 'No Machinefiles here yet']);

        // When - a folder is chosen in the panel, then a file is saved in it by another editor
        await page.getByRole('button', { name: 'Open folder', exact: true }).press('Enter');
        await textIn(page, ['main h2', 'machines']);
        const before = await page.locator('main .pgrid', { hasText: 'Nightly' }).count();
        await page.evaluate(() => globalThis.dispatchEvent(new Event('engine-edited')));
        await page.locator('main .pgrid', { hasText: 'Nightly' }).waitFor();

        // Then - the file was not there, and nothing but Machinefiles is listed
        expect(before).toBe(0);
        await expect(visible(page.locator('main'))).resolves.not.toContain('The tools of the team');
        await page.context().close();
    });

    test('closing a folder says nothing is deleted, then leaves the person’s own', async () => {
        // Given - two folders, of which only the opened one can be closed
        const page = await staged('two');
        const close = page.getByRole('button', { name: /^Close folder /u });
        await close.first().waitFor();
        await expect(close.count()).resolves.toBe(1);

        // When - its button is pressed, and the question answered
        await close.press('Enter');
        const sheet = page.getByRole('alertdialog');
        await sheet.waitFor();
        const asked = await visible(sheet);
        await sheet.getByRole('button', { name: /Close folder/u }).click();
        await textIn(page, ['main h2', 'machines'], 'hidden');

        // Then - the words say what stays, the other folder is there, and the focus is not lost
        expect(asked).toContain('Nothing is deleted from your disk');
        await expect(visible(page.locator('main h2'))).resolves.toContain('Your folder');
        await expect(page.evaluate(() => document.activeElement === document.body)).resolves.toBe(
            false,
        );
        await page.context().close();
    });

    test.each([
        ['missing', /no longer where you opened it/u, /Put it back/u],
        ['macos', /macOS does not let Spwn read this folder/u, /System Settings/u],
        ['rights', /do not have the right to read/u, /Get Info/u],
    ] as const)('a folder that is %s says so, what to do, and can be closed', async (...told) => {
        // Given - a folder in that state
        const [folders, why, repair] = told;
        const page = await staged(folders);

        // When - the page is drawn
        await textIn(page, ['main', why]);

        // Then - with its way out, and its button
        await textIn(page, ['main', repair]);
        await expect(
            page.getByRole('button', { name: 'Close folder lab', exact: true }).count(),
        ).resolves.toBe(1);
        await page.context().close();
    });

    test('a folder the engine refuses says why on the page', async () => {
        // Given - a folder that is already open
        const page = await staged('busy');

        // When - it is chosen again
        await page.getByRole('button', { name: 'Open folder', exact: true }).click();

        // Then - the page says so
        const said = page.getByRole('alert');
        await said.waitFor();
        await expect(visible(said)).resolves.toContain('This folder is already open, as machines.');
        await page.context().close();
    });
});
