import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { boxOf, closed, shown, textIn, visible, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

describe.each(['cr', 'wk'] as const)('folders — the Machinefiles of the person in %s', (engine) => {
    const staged = async (folders: string, width = 1440) =>
        await windowOn(website, engine, {
            query: `real&folders=${folders}`,
            route: 'build',
            width,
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

    test('a closed folder inside an open one is said, and the folder is not called empty', async () => {
        // Given - a folder whose Machinefiles cannot be read
        const page = await staged('inside');

        // When - it is drawn
        await shown(page, '.folder-fault');

        // Then - what is closed is named with the way out, and nothing says there is no file
        await expect(visible(page.locator('.folder-fault'))).resolves.toMatch(
            /^\s*machinefiles: you do not have the right to read it\. In Finder.*Read only\.\s*$/u,
        );
        await expect(visible(page.locator('main'))).resolves.not.toContain('No Machinefiles here');
        // Then - the line stands on the page, and no frame cuts its dot
        await expect(
            page
                .locator('.folder-fault')
                .evaluate((line) => getComputedStyle(line.parentElement ?? line).boxShadow),
        ).resolves.toBe('none');
        await page.context().close();
    });

    test('a second copy says that its files use the first one', async () => {
        // Given - two copies of one folder, whose files call both by the name of the first
        const page = await staged('copies');

        // When - they are drawn
        await shown(page, '.folder-fault');

        // Then - one line says it, of the second copy alone
        await expect(page.locator('.folder-fault').allInnerTexts()).resolves.toStrictEqual([
            'Some files here use @machines/…, which is the copy in ~/Projects/machines, not this one.',
        ]);
        await page.context().close();
    });

    test('a folder whose files use a shared source is not told to open again', async () => {
        // Given - a folder whose files call it by the name of a source shared at an address
        const page = await staged('shared');

        // When - it is drawn
        await shown(page, '.folder-fault');

        // Then - the line says whose name it is, and gives no way out that would change nothing
        await expect(page.locator('.folder-fault').allInnerTexts()).resolves.toStrictEqual([
            'Some files here use @machines/…, which is the shared source of that name, not this folder.',
        ]);
        await page.context().close();
    });

    test.each([1440, 1100, 900])(
        'a card keeps one size whatever their number, at %i',
        async (width) => {
            // Given - a folder of two files, and one of a single file
            const page = await staged('accents', width);
            await textIn(page, ['main .pgrid', 'Valise']);

            // When - each card is measured
            const [two, one] = [
                await boxOf(page.locator('.folder-files .pcard', { hasText: 'Notes' })),
                await boxOf(page.locator('.folder-files .pcard', { hasText: 'Valise' })),
            ];

            // Then - both are as wide
            expect(Math.abs(one.width - two.width)).toBeLessThan(1);
            await page.context().close();
        },
    );

    test('the dot of a folder that is not read stands on the line of its title', async () => {
        // Given - a folder whose trouble takes several lines
        const page = await staged('missing', 900);
        await shown(page, '.folder-said .dot');

        // When - the dot and the title are measured
        const [dot, title] = [
            await boxOf(page.locator('.folder-said .dot')),
            await boxOf(page.locator('.folder-said .tx > *').first()),
        ];

        // Then - their centres meet within two pixels
        expect(Math.abs(dot.y + dot.height / 2 - title.y - title.height / 2)).toBeLessThan(2);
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
        await expect(visible(results)).resolves.toContain(
            'The folder is still open: Spwn could not write the change to your disk.',
        );
        await expect(visible(results)).resolves.not.toContain('cause above');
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
