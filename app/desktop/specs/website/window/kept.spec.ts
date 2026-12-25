import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, following, textIn, textOn, visible, windowOn } from './__setup__/drawn.ts';
import type { Engine } from './__setup__/measure.ts';

type Page = Awaited<ReturnType<typeof windowOn>>;
type Locator = ReturnType<Page['locator']>;

afterAll(closed);

// value: the pages that draw the list, which alone say its date before the engine lists anything.
const LISTING = /^(?:devices|machine)/u;

const DATED = ['main', /as of \d\d:\d\d/iu] as const;

// invariant: a page is drawn first without a list, under a title that leaves with it, and that page says no date
// either: one that kept a list is open once its date is said, or on a page that draws no list, its machines.
async function opened(engine: Engine, kept = '', route = 'machines'): Promise<Page> {
    const page = await windowOn(website, engine, {
        query: `real&kept=${kept}`,
        route,
        width: 1440,
    });
    await following(page);
    if (kept !== 'other') {
        await textIn(page, LISTING.test(route) ? DATED : ['.nav', 'books']);
    }
    return page;
}

// value: the engine of the page lists, ends an act, ends, or comes back: it is back once the window, which tries on its
// value: own, asked it again.
async function engineDoes(page: Page, does: string): Promise<void> {
    await page.evaluate((name) => {
        globalThis.dispatchEvent(new Event(`engine-${name}`));
    }, does);
    if (does === 'back') {
        await following(page);
    }
}

const ROUTES = [
    '',
    'devices',
    'extensions',
    'journal',
    'library',
    'library/images',
    'library/webdev',
    'machine/books/overview',
    'machines',
    'overview/health',
    'overview/rules',
    'settings',
] as const;

// value: what the line of a cut could not show whole.
const shortened = async (page: Page): Promise<readonly string[]> =>
    await page
        .locator('main .dated, main .dated > *')
        .evaluateAll((parts) =>
            parts
                .filter((one) => one.clientWidth > 0 && one.scrollWidth > one.clientWidth)
                .map((one) => one.textContent),
        );

const ROWS = '.tbl.fleet tbody tr';

const rowOf = (page: Page, name: string) => page.locator(ROWS, { hasText: name });

const topOf = async (part: Locator): Promise<number | undefined> => {
    const box = await part.boundingBox();
    return box?.y;
};

// value: where the first row of the page and the first machine of the sidebar stand.
const placesOf = async (page: Page): Promise<readonly (number | undefined)[]> =>
    await Promise.all(
        [ROWS, '.nav .ni.child'].map(async (rows) => await topOf(page.locator(rows).first())),
    );

// value: the colours the dots of the running machines and of the others are filled with, each once.
const coloursOf = async (page: Page): Promise<readonly string[]> =>
    await page
        .locator('.dot:not([data-tone="off"], [data-tone="busy"])')
        .evaluateAll((dots) => [
            ...new Set(dots.map((dot) => getComputedStyle(dot).backgroundColor)),
        ]);

// value: the verb of a row is drawn while the row is pointed at.
async function start(page: Page): Promise<void> {
    await rowOf(page, 'books').hover();
    await rowOf(page, 'books').getByRole('button', { name: 'Start' }).click();
}

describe.each(['cr', 'wk'] as const)('kept — the last list in %s', (engine) => {
    test('the machines last seen are drawn with their date before the engine lists them', async () => {
        // Given - an engine that has not answered yet
        const page = await opened(engine);
        await textIn(page, [ROWS, 'books']);
        const before = await visible(page.locator('main'));
        const places = await placesOf(page);

        // When - it lists its machines
        await engineDoes(page, 'listed');
        await textIn(page, DATED, 'hidden');

        // Then - the date was said under the title, and nothing moved when it left
        expect(before).toMatch(/machines?\s+· as of \d\d:\d\d[\s\S]*dev[\s\S]*ios-build/u);
        await expect(placesOf(page)).resolves.toStrictEqual(places);
        await page.context().close();
    });

    test('a list kept by another build is never drawn', async () => {
        // Given - a list the build before this one kept
        const page = await opened(engine, 'other', 'library');
        const listed = page.getByRole('navigation').getByText('books');
        const before = await listed.count();

        // When - the engine lists its machines
        await engineDoes(page, 'listed');
        await textIn(page, ['.nav', 'books']);

        // Then - no machine was drawn before that
        expect(before).toBe(0);
        await page.context().close();
    });

    test('a start pressed on the kept list answers at once, asks on the true list, and leaves the row once it runs', async () => {
        // Given - Start pressed before the engine listed anything
        const page = await opened(engine);
        const row = rowOf(page, 'books');
        await start(page);
        await textIn(page, [ROWS, /books[\s\S]*Checking…/u]);
        await expect(row.getByRole('button', { name: 'Start' }).count()).resolves.toBe(0);

        // When - the list comes and the question is answered yes, then the start ends and the list follows it
        await engineDoes(page, 'listed');
        await page.getByRole('alertdialog').getByRole('button', { name: 'Start' }).click();
        await textIn(page, [ROWS, /books[\s\S]*Starting…/u]);
        await engineDoes(page, 'acted');
        await engineDoes(page, 'listed');

        // Then - the word left, and the row can be stopped
        await textIn(page, [ROWS, 'Starting…'], 'hidden');
        await row.hover();
        await expect(row.getByRole('button', { name: 'Stop' }).isEnabled()).resolves.toBe(true);
        await page.context().close();
    });

    test('a start of a machine that is gone sends nothing and says so', async () => {
        // Given - Start pressed on a machine the engine no longer has
        const page = await opened(engine, 'gone');
        await start(page);
        await engineDoes(page, 'listed');

        // Then - its row leaves, and one sentence says why
        await textIn(page, [ROWS, 'books'], 'hidden');
        await expect(textOn(page, /^This Mac does not list books/u)).resolves.toBeUndefined();
        await page.context().close();
    });

    test('an engine that ends leaves the page, dated, and comes back alone', async () => {
        // Given - a list read, then the engine gone
        const page = await opened(engine);
        await engineDoes(page, 'listed');
        await textIn(page, DATED, 'hidden');
        const places = await placesOf(page);
        const live = await coloursOf(page);
        await engineDoes(page, 'cut');
        await textOn(page, 'Engine not answering');
        await textIn(page, DATED);
        await expect(page.getByRole('button', { name: 'Try again' }).count()).resolves.toBe(1);
        await expect(placesOf(page)).resolves.toStrictEqual(places);
        const muted = await coloursOf(page);

        // When - it answers again, with nobody pressing
        await engineDoes(page, 'back');
        await engineDoes(page, 'listed');
        await textIn(page, DATED, 'hidden');

        // Then - nothing moved, and the colours of now left with the engine and came back with it
        await expect(placesOf(page)).resolves.toStrictEqual(places);
        expect([live.length > 1, muted.length]).toStrictEqual([true, 1]);
        await expect(coloursOf(page)).resolves.toStrictEqual(live);
        await page.context().close();
    });

    test('a cut is said once, under the title, in the same words from its first moment, with no path', async () => {
        // Given - a page drawn on a true list
        const page = await opened(engine, '', 'machine/This%20Mac/overview');
        await engineDoes(page, 'listed');
        await textIn(page, DATED, 'hidden');

        // When - the engine ends
        await engineDoes(page, 'cut');
        await textOn(page, 'Engine not answering');

        // Then - nothing is asked of the owner while the app starts it again, and no path is on the page
        await expect(page.locator('[data-engine="absent"]').count()).resolves.toBe(0);
        await expect(visible(page.locator('body'))).resolves.not.toMatch(
            /engine\.sock|Quit and reopen|ended the call/u,
        );
        await page.context().close();
    });

    test('the Activity keeps its last figure, dated, from a cut to the first answer after it', async () => {
        // Given - the Activity of this Mac, read
        const page = await opened(engine, '', 'machine/This%20Mac/usage');
        await engineDoes(page, 'listed');
        await textIn(page, ['.current-load', /\d+\s*%/u]);

        // When - its engine ends, then comes back
        await engineDoes(page, 'cut');
        await textOn(page, 'Engine not answering');
        const cut = await visible(page.locator('.current-load'));
        await engineDoes(page, 'back');
        await engineDoes(page, 'listed');
        await textIn(page, DATED, 'hidden');

        // Then - a figure at each moment, never the words of a load that was never read
        expect(cut).toMatch(/\d+\s*%/u);
        await expect(visible(page.locator('.current-load'))).resolves.toMatch(/\d+\s*%/u);
        await page.context().close();
    });

    test.each(ROUTES)(
        'the page at "%s" stays where it is when its engine ends, which is said under its title',
        async (route) => {
            // Given - a page drawn on a true list
            const page = await opened(engine, '', route);
            await engineDoes(page, 'listed');
            await textIn(page, DATED, 'hidden');
            const title = page.locator('main h1');
            const under = page.locator('main .in > :last-child');
            const places = [await topOf(title), await topOf(under)];
            const box = await title.boundingBox();

            // When - the engine ends
            await engineDoes(page, 'cut');
            await textOn(page, 'Engine not answering');

            // Then - it is said just under the title, or the words there, and neither the title nor what is under it moved
            const said = await topOf(page.locator('main .dated'));
            const below = (said ?? 0) - (box?.y ?? 0) - (box?.height ?? 0);
            expect(below).toBeGreaterThanOrEqual(0);
            expect(below).toBeLessThanOrEqual(48);
            await expect(Promise.all([topOf(title), topOf(under)])).resolves.toStrictEqual(places);

            // Then - in the smallest window its date, its words and its way out are whole on their line
            await page.setViewportSize({ height: 640, width: 900 });
            await expect(shortened(page)).resolves.toStrictEqual([]);
            await page.context().close();
        },
    );
});
