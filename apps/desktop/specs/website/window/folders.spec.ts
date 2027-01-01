import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { boxOf, closed, shown, textIn, visible, windowOn } from './__setup__/drawn.ts';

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
        await textIn(page, ['main .pgrid', 'Nightly']);

        // Then - the file was not there, and nothing but Machinefiles is listed
        expect(before).toBe(0);
        await expect(visible(page.locator('main'))).resolves.not.toContain('The tools of the team');
        await page.context().close();
    });

    test('closing a folder says nothing is deleted, then leaves the person’s own', async () => {
        // Given - two folders, of which only the opened one can be closed
        const page = await staged('two');
        const close = page.getByRole('button', { name: /^Close folder /u });
        await shown(page, 'main .sxh .acts button');
        await expect(close.count()).resolves.toBe(1);

        // When - its button is pressed, and the question answered
        await close.press('Enter');
        const sheet = page.getByRole('alertdialog');
        await shown(page, '[role="alertdialog"]');
        const asked = await visible(sheet);
        await sheet.getByRole('button', { name: /Close folder/u }).click();
        await textIn(page, ['main h2', 'machines'], 'hidden');

        // Then - the words say what stays, the other folder is there, and the focus is not lost
        expect(asked).toContain('Nothing is deleted from your disk');
        await expect(visible(page.locator('main h2'))).resolves.toContain('Your folder');
        await expect(page.evaluate(() => document.activeElement?.tagName)).resolves.toBe('H1');
        await page.context().close();
    });

    test.each([
        ['missing', /no longer where you opened it/u, /Put it back/u],
        ['macos', /macOS does not let Spwn read this folder/u, /System Settings/u],
        ['rights', /do not have the right to read/u, /Get Info/u],
        ['others', /Other people can change this folder/u, /give everyone but you Read only/u],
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
        await shown(page, '[role="alert"]');
        await expect(visible(said)).resolves.toContain('This folder is already open.');
        await page.context().close();
    });

    test('a folder macOS refuses while it is opened says macOS, and where to allow it', async () => {
        // Given - a folder macOS keeps closed
        const page = await staged('refusing');

        // When - it is chosen in the panel
        await page.getByRole('button', { name: 'Open folder', exact: true }).click();

        // Then - the page says who refused it, and the way out
        const said = page.getByRole('alert');
        await shown(page, '[role="alert"]');
        await expect(visible(said)).resolves.toMatch(
            /macOS does not let Spwn read this folder\. Allow Spwn in System Settings/u,
        );
        await page.context().close();
    });

    test('a folder chosen is said open by its own name', async () => {
        // Given - the person's own folder alone
        const page = await staged('own');

        // When - a folder is chosen in the panel
        await page.getByRole('button', { name: 'Open folder', exact: true }).click();

        // Then - a screen reader hears it
        await textIn(page, ['#live', 'machines is open'], 'attached');
        await expect(page.locator('#live').textContent()).resolves.toBe('machines is open');
        await page.context().close();
    });

    test('a folder is called what it is on the disk, and its path is short with the whole one in reach', async () => {
        // Given - a folder whose name holds accents and spaces
        const page = await staged('accents');

        // When - it is drawn
        await textIn(page, ['main h2', 'Été de Jean']);

        // Then - the name the engine gave it is not drawn, and the whole path is there for who points at it or hears it
        const path = page.locator('.folder-path', { hasText: 'Jean' });
        await expect(path.getAttribute('title')).resolves.toBe('/Users/you/Documents/Été de Jean');
        await expect(visible(path)).resolves.toContain('~/Documents/Été de Jean');
        await expect(visible(page.locator('main h2'))).resolves.not.toContain('ete-de-jean');
        await expect(
            page.getByRole('button', { name: 'Close folder Été de Jean', exact: true }).count(),
        ).resolves.toBe(1);
        await page.context().close();
    });

    test('a file that cannot be read says why under its folder, beside the others', async () => {
        // Given - a folder with one file its owner has no right to read
        const page = await staged('faults');

        // When - it is drawn
        await shown(page, '.folder-fault');

        // Then - the file is named with the way out, and the other one is listed
        await expect(visible(page.locator('.folder-fault'))).resolves.toMatch(
            /release-runner: you do not have the right to read it\. In Finder/u,
        );
        await expect(page.locator('main .pgrid', { hasText: 'Review' }).count()).resolves.toBe(1);
        await page.context().close();
    });

    test('a search leaves the files that match, and the folders that hold one', async () => {
        // Given - two folders
        const page = await staged('two');
        await textIn(page, ['main h2', 'machines']);

        // When - a word of one file is searched, then a word of none
        const search = page.getByLabel('Search Machinefiles');
        await search.fill('iphone');
        await textIn(page, ['main h2', 'machines'], 'hidden');
        const found = await visible(page.locator('main .pgrid'));
        await search.fill('nothing like it');
        await textIn(page, ['main', 'No Machinefiles match this search.']);

        // Then - that file alone was left
        expect(found).toContain('iPhone app');
        expect(found).not.toContain('Notes');
        await page.context().close();
    });

    test('a folder that could not be closed says so on the page, and stays', async () => {
        // Given - an engine whose disk keeps nothing
        const page = await staged('kept');
        await page.getByRole('button', { name: 'Close folder machines', exact: true }).click();

        // When - the question is answered
        await page
            .getByRole('alertdialog')
            .getByRole('button', { name: /Close folder/u })
            .click();

        // Then - the failure is drawn until it is dismissed, and the folder is still listed
        const results = page.getByRole('region', { name: 'Results' });
        await shown(page, 'section[aria-label="Results"]');
        await expect(visible(results)).resolves.toMatch(/disk|kept|record/u);
        await expect(visible(page.locator('main h2'))).resolves.toContain('machines');
        await page.context().close();
    });

    test('the way to close a folder is on the line of its name, and the shelf stands clear of the last one', async () => {
        // Given - two folders above the starting points
        const page = await staged('two');
        const close = page.getByRole('button', { name: 'Close folder machines', exact: true });
        await shown(page, 'main .sxh .acts button');

        // When - each is measured
        const [button, name, last, shelf] = [
            await boxOf(close),
            await boxOf(page.locator('main h2', { hasText: 'machines' })),
            await boxOf(page.locator('main .sx:has(.folder-path)').last()),
            await boxOf(page.locator('main .build-shelf')),
        ];

        // Then - the two centres meet within two pixels, and the gap is wider than any between two folders
        expect(Math.abs(button.y + button.height / 2 - name.y - name.height / 2)).toBeLessThan(2);
        const first = await boxOf(page.locator('main .sx:has(.folder-path)').first());
        expect(shelf.y - last.y - last.height).toBeGreaterThan(
            1.5 * (last.y - first.y - first.height),
        );
        await page.context().close();
    });
});
