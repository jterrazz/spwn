import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, shown, textIn, visible, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

type Page = Awaited<ReturnType<typeof windowOn>>;

// value: the machines of the side bar, and those of the Machines page, each with how far it stands in.
const aside = async (page: Page) =>
    await page
        .locator('.ni.child')
        .evaluateAll((all) =>
            all.map(
                (one) =>
                    `${one.dataset.depth ?? '0'} ${one.querySelector('.lb')?.textContent ?? ''}`,
            ),
        );
const listed = async (page: Page) =>
    await page
        .locator('table.fleet tbody tr')
        .evaluateAll((all) =>
            all.map((one) => [
                one.querySelector('.nm')?.textContent ?? '',
                one.querySelector('button')?.style.marginLeft ?? '',
            ]),
        );
const section = (page: Page, title: string) =>
    page.locator('section', { has: page.getByRole('heading', { exact: true, name: title }) });

const TREE = ['0 dev', '1 tests', '2 tests-linux', '2 tests-macos', '1 preview', '0 books'];

describe.each(['cr', 'wk'] as const)('family — machines that make machines in %s', (engine) => {
    const on = async (held: string, route: string, width = 1440) =>
        await windowOn(website, engine, {
            query: held === 'signs' ? 'real&signs' : `real=${held}`,
            route,
            width,
        });

    test('each machine stands under the one that made it, in the side bar and on the page', async () => {
        // Given - three levels, and one machine apart
        const page = await on('family', 'machines');

        // Then - both lists have the same order, each level further in
        await expect(aside(page)).resolves.toStrictEqual(TREE);
        await expect(listed(page)).resolves.toStrictEqual([
            ['Mac Mini', ''],
            ['dev', ''],
            ['tests', '22px'],
            ['tests-linux', '36px'],
            ['tests-macos', '36px'],
            ['preview', '22px'],
            ['books', ''],
            ['Studio', ''],
        ]);
        await page.context().close();
    });

    test('names of the third level read whole at 900, and a deeper one stands there and names its maker', async () => {
        // Given - three levels, then four, in a narrow window
        const [three, four] = [
            await on('family', 'machines', 900),
            await on('deep', 'machines', 900),
        ];

        // When - each name is measured against its room
        const cut = [];
        for (const page of [three, four]) {
            cut.push(
                ...(await page
                    .locator('table.fleet .nm')
                    .evaluateAll((all) =>
                        all
                            .filter((one) => one.scrollWidth > one.clientWidth)
                            .map((one) => one.textContent),
                    )),
            );
        }
        const rows = await listed(four);

        // Then - none is cut, and the fourth level is no further in than the third
        expect(cut).toStrictEqual([]);
        expect(rows.slice(3, 5)).toStrictEqual([
            ['tests-linux', '36px'],
            ['tests-linux-arm', '36px'],
        ]);
        await expect(four.getByText('Made by tests-linux').count()).resolves.toBe(1);
        await three.context().close();
        await four.context().close();
    });

    test('a name too long for its room is whole on hover and to a screen reader', async () => {
        // Given - names of sixty characters
        const page = await on('long', 'machines', 900);

        // Then - both lists hold the whole name of each
        const held = await page.locator('table.fleet tr.kid .nm').evaluateAll((all) =>
            all.map((one) => {
                const name = one.textContent;
                const button = one.closest('button');
                return [name.length, button?.title.startsWith(name), button?.ariaLabel === name];
            }),
        );
        expect(held).toStrictEqual(Array.from({ length: 3 }, () => [60, true, true]));
        await page.context().close();
    });

    test('a folded machine counts what it hides, says one needs its owner, and opens for the page of one', async () => {
        // Given - a machine with four under it, one of them with a failing check
        const page = await on('family', 'overview');

        // When - it is folded, then the page of the deepest is opened
        await page.getByRole('button', { name: 'Hide the machines dev made' }).press('Enter');
        const [folded, row] = [await aside(page), page.locator('.ni.child').first()];
        const said = await row.textContent();
        await page.evaluate(() => {
            location.hash = '#/machine/tests-linux/overview';
        });
        await textIn(page, ['.headwrap', 'tests-linux']);
        await shown(page, '.ni.child[aria-current]');

        // Then - nothing that needs the owner was hidden in silence, and the open page is in the tree
        expect(folded).toStrictEqual(['0 dev', '0 books']);
        expect(said).toBe('dev4A machine under it needs you');
        await expect(aside(page)).resolves.toStrictEqual(TREE);
        await page.context().close();
    });

    test('the arrows fold, unfold and go up a level', async () => {
        // Given - the focus on the deepest machine
        const page = await on('family', 'overview');
        const focused = async () =>
            await page.evaluate(
                () => document.querySelector<HTMLElement>('[data-target]:focus')?.dataset.target,
            );
        await page.locator('[data-target="tests-macos"]').focus();

        // When - left goes up, then folds, then right unfolds
        await page.keyboard.press('ArrowLeft');
        const up = await focused();
        await page.keyboard.press('ArrowLeft');
        const folded = await aside(page);
        await page.keyboard.press('ArrowRight');

        // Then - the focus is on its maker, and what was folded is back
        expect(up).toBe('tests');
        expect(folded).toStrictEqual(['0 dev', '1 tests', '1 preview', '0 books']);
        await expect(aside(page)).resolves.toStrictEqual(TREE);
        await page.context().close();
    });

    test('the page of a machine says who made it, what it may do, what it made and what it did', async () => {
        // Given - one made by another, that made two, whose door is shut
        const page = await on('family', 'machine/tests/overview');
        const may = section(page, 'What it may do');
        await textIn(page, ['main section', 'It cannot do it now']);
        await textIn(page, ['main section', 'Given by Developer.']);

        // Then - each is in words, with what to do, and none of it says you
        const rights = await visible(may);
        expect(rights).toContain('create machines, and start, stop or delete the ones it made');
        expect(rights).toContain('Its disk is full. Free some room in it, then restart it.');
        const did = await visible(section(page, 'What it did'));
        expect(did).toMatch(
            /Could not delete dev\. It is protected from other machines\. · 3 times/u,
        );
        expect(did).toContain('Created tests-macos');
        expect(did).not.toMatch(/\byou\b/iu);
        await page.context().close();
    });

    test('the page of a machine leads to those it made, and theirs back to it', async () => {
        // Given - a machine that made two, and whose maker its header names
        const page = await on('family', 'machine/tests/overview');
        await textIn(page, ['.headwrap', /made by dev on [A-Z][a-z]{2} \d+, \d\d:\d\d/u]);

        // When - one it made is pressed, then the maker in the header of that one
        await section(page, 'Machines it made').getByText('tests-linux').click();
        await textIn(page, ['.headwrap h1', 'tests-linux']);
        await page.locator('.headwrap').getByRole('button', { exact: true, name: 'tests' }).click();
        await textIn(page, ['.headwrap h1', /^tests$/u]);

        // Then - the first page is back, with both
        await expect(visible(section(page, 'Machines it made'))).resolves.toMatch(
            /tests-linux[\s\S]*tests-macos/u,
        );
        await page.context().close();
    });

    test('hundreds of refusals are one line, on the page of the machine and in the Journal', async () => {
        // Given - a machine refused two hundred and fourteen times
        const page = await on('family', 'machine/preview/overview');
        const line = 'ould not create scratch. It may not create or delete machines.';
        const own = page.locator('.recorded', { hasText: line });
        await textIn(page, ['.recorded', line]);
        const [before, said] = [await own.count(), await visible(own)];

        // When - the Journal of that machine is opened
        await page.evaluate(() => {
            location.hash = '#/journal?machine=preview';
        });
        await textIn(page, ['main h1', 'Journal']);

        // Then - it is there once too, beside the line that made the machine
        const after = [await own.count(), await page.locator('.recorded').count()];
        expect(said).toMatch(/Could not create scratch[\s\S]*214 times/u);
        expect([before, ...after]).toStrictEqual([1, 1, 2]);
        await expect(visible(own)).resolves.toContain(`Machine preview c${line}`);
        await page.context().close();
    });

    test('makers that turn in a ring, or that nobody lists, hide no machine', async () => {
        // Given - two that made each other, one they made, one that made itself, and one of an unknown maker
        const page = await on('loop', 'machines');

        // Then - each is there once, in both lists
        const all = ['dev', 'books', 'alone', 'lost', 'tests'];
        await expect(aside(page)).resolves.toStrictEqual(all.map((one) => `0 ${one}`));
        const rows = await listed(page);
        expect(rows.map(([name]) => name)).toStrictEqual(['Mac Mini', ...all, 'Studio']);
        await page.context().close();
    });

    test('a machine whose maker is deleted stays in the list and says it', async () => {
        // Given - one made by a deleted machine
        const page = await on('orphans', 'machines');

        // Then - it stands with the others, and its maker is named without a link
        const row = page.locator('table.fleet tbody tr', { hasText: 'tests' });
        await expect(visible(row)).resolves.toContain('Made by builder, deleted');
        await expect(aside(page)).resolves.toContain('0 tests');
        await page.context().close();
    });

    test('the delete of a machine that made others says which stay', async () => {
        // Given - a stopped machine that made two, in a small window
        const page = await on('halted', 'machine/dev/overview', 900);

        // When - its delete is asked
        await page.getByRole('button', { name: /^More/u }).first().click();
        await page.getByRole('menuitem', { name: /^Delete/u }).click();
        await shown(page, '[aria-modal="true"]');
        const sheet = page.locator('[aria-modal="true"]');

        // Then - the sheet names them
        await expect(visible(sheet)).resolves.toContain(
            'The machines it made stay: “tests” and “preview”',
        );
        await page.context().close();
    });

    test('with no machine made by another, no row has a fold, an inset or a section more', async () => {
        // Given - the Mac of the other suites
        const page = await on('signs', 'machine/dev/overview');

        // Then - nothing of this is drawn
        const more = page.locator('.guest-row .fold, .ni.child[style], .ni.child[data-depth]');
        await expect(more.count()).resolves.toBe(0);
        await expect(page.getByText('Machines it made').count()).resolves.toBe(0);
        await expect(page.getByText('made by').count()).resolves.toBe(0);
        await page.context().close();
    });
});
