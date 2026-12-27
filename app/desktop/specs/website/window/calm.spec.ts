import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, shown, textIn, turned, windowOn } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { CLOCK } from './__setup__/state.ts';

const ENGINES = [{ engine: 'cr' as const }, { engine: 'wk' as const }];

const DRAWN = ENGINES.flatMap(({ engine }) => [
    { engine, width: 1440 },
    { engine, width: 900 },
]);

type Page = Awaited<ReturnType<typeof windowOn>>;

const SHEET = '#ovl .sheet';

// value: a sheet refuses a Return for its first half second, which is made for what opened it.
const STANDS = 600;

// value: each page with what it draws only once its data came.
const PAGES = [
    ['overview', 'main >> text="Devices"'],
    ['journal', '.recorded'],
    ['overview/rules', '.rrow'],
    ['overview/health', '.unchecked'],
    ['machine/This%20Mac/overview', 'main >> text="Memory"'],
    ['machine/dev/overview', 'main >> text="Memory"'],
    ['library/gallery', '.in [role="tab"]'],
] as const;

// value: every tab of a machine, by the name of its page: another opens the Overview in its place.
const TABS = [
    'overview',
    'machinefile',
    'accounts',
    'usage',
    'network',
    'servers',
    'storage',
] as const;

const go = async (page: Page, route: string): Promise<void> => {
    await page.evaluate((to) => {
        location.hash = `#/${to}`;
    }, route);
};

const focusOf = async (page: Page): Promise<string> =>
    await page.evaluate(
        async () =>
            await new Promise<string>((resolve) => {
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        resolve(document.activeElement?.tagName ?? '');
                    });
                });
            }),
    );

// value: a sign-in to GitHub whose code waits in its sheet, on a clock the story moves.
async function waitingOn(engine: 'cr' | 'wk'): Promise<Page> {
    const { page } = await opened(await browserOf(engine), 1440);
    await page.clock.install({ time: CLOCK });
    await page.goto(`${website.origin}/proof.html#/machine/domekitchen-linux/accounts`);
    await textIn(page, ['.sign-state', 'GitHub']);
    await page.clock.pauseAt(new Date(CLOCK.getTime() + 60_000));
    await page.locator('.sign-state', { hasText: 'GitHub' }).getByRole('button').click();
    await page
        .locator(SHEET)
        .getByRole('button', { name: /^Sign in/u })
        .click();
    await textIn(page, [SHEET, 'Waiting for GitHub']);
    return page;
}

afterAll(closed);

describe('calm', () => {
    test.each(ENGINES)(
        'the title of a page keeps the focus once its data came, in $engine',
        async ({ engine }) => {
            // Given - the window on Machines, on an engine whose every word comes late
            const query = 'real&late=300';
            const page = await windowOn(website, engine, { query, route: 'machines', width: 1440 });
            const held: (readonly [string, string])[] = [];

            // When - each page is opened and draws what it was told
            for (const [route, drawn] of PAGES) {
                await go(page, route);
                await shown(page, drawn);
                held.push([route, await focusOf(page)]);
                await go(page, 'machines');
                await textIn(page, ['main h1', 'Machines']);
            }
            await page.context().close();

            // Then - its title has the focus
            expect(held).toStrictEqual(PAGES.map(([route]) => [route, 'H1']));
        },
    );

    test.each(ENGINES)(
        'a key pressed at once is never stolen by the title, in $engine',
        async ({ engine }) => {
            // Given - a journal that opens before its lines came
            const query = 'real&late=600';
            const page = await windowOn(website, engine, { query, route: 'machines', width: 1440 });
            await go(page, 'journal');
            await textIn(page, ['main h1', 'Journal']);

            // When - the person moves to the search of the top bar before the lines are drawn
            await page.evaluate(() => {
                document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Tab' }));
                [...document.querySelectorAll<HTMLElement>('.top button')]
                    .find((one) => one.textContent.includes('Find or do'))
                    ?.focus();
            });
            const moved = await focusOf(page);
            await shown(page, '.recorded');
            const kept = await focusOf(page);
            await page.context().close();

            // Then - what they chose keeps it
            expect([moved, kept]).toStrictEqual(['BUTTON', 'BUTTON']);
        },
    );

    test.each(ENGINES)(
        'a sign-in cancelled gives the focus back to the button that opened it, in $engine',
        async ({ engine }) => {
            // Given - a sign-in whose code waits in its sheet
            const page = await waitingOn(engine);

            // When - it is cancelled, and its end is told
            await page.locator(SHEET).getByRole('button', { name: 'Cancel' }).click();
            await page.clock.runFor(3000);
            await textIn(page, [SHEET, 'GitHub'], 'hidden');
            await turned(page);
            await page.clock.runFor(1000);
            const opener = page.locator('.sign-state', { hasText: 'GitHub' });
            await shown(page, '.sign-state:has-text("GitHub") button:focus');
            const back = await opener
                .getByRole('button')
                .evaluate((one) => one === document.activeElement);
            await page.context().close();

            // Then - the button has the focus
            expect(back).toBe(true);
        },
    );

    test.each(ENGINES)(
        'what the window said leaves its hidden line, in $engine',
        async ({ engine }) => {
            // Given - a sign-in that ends well, on a clock the story moves
            const page = await waitingOn(engine);
            await page.clock.runFor(3000);
            await textIn(page, [SHEET, /signed in to GitHub/u]);
            await turned(page);
            await page.clock.runFor(1000);
            await textIn(page, ['#live', /signed in to GitHub/u]);
            const live = page.locator('#live');
            const said = await live.textContent();

            // When - there was time to read it
            await page.clock.runFor(30_000);
            // value: the clock fires the timer that clears the line. React draws the change in its own task.
            await turned(page);
            const after = await live.textContent();
            await page.context().close();

            // Then - it was said, then the line is empty
            expect(said).toMatch(/signed in to GitHub/u);
            expect(after).toBe('');
        },
    );

    test.each(DRAWN)(
        'a sign-in that waits is seen on the Overview of its machine, in $engine at $width',
        async ({ engine, width }) => {
            // Given - a sign-in of dev whose sheet was closed while it waits
            const page = await windowOn(website, engine, {
                query: 'real&signs',
                route: 'machine/dev/accounts',
                width,
            });
            await page.locator('.sign-state', { hasText: 'GitHub' }).getByRole('button').click();
            await page
                .locator(SHEET)
                .getByRole('button', { name: /^Sign in/u })
                .click();
            await textIn(page, [SHEET, 'WDJB-MJHT']);
            await page.keyboard.press('Escape');
            await textIn(page, [SHEET, 'WDJB-MJHT'], 'hidden');

            // When - its machine is opened from Machines, and its code asked for again
            await go(page, 'machines');
            await page.locator('main').getByText('dev', { exact: true }).first().click();
            const card = page.getByRole('region', { name: /^Signing in/u });
            const said = await card.textContent();
            await card.getByRole('button', { name: 'Show the code' }).click();
            await textIn(page, [SHEET, 'WDJB-MJHT']);
            await page.context().close();

            // Then - the card says where it waits, and never its code or a time
            expect(said).toContain('Waiting for you at github.com');
            expect(said).not.toMatch(/WDJB|\d s\b/u);
        },
    );

    test.each(ENGINES)(
        'a spawn opens on an image of this Mac, and Return never starts a download, in $engine',
        async ({ engine }) => {
            // Given - an engine that holds one image of the three it can spawn
            const page = await windowOn(website, engine, {
                query: 'real',
                route: 'machines',
                width: 1440,
            });
            await page
                .locator('main')
                .getByRole('button', { name: /^Spawn/u })
                .first()
                .click();
            const picked = page.locator(`${SHEET} [role="option"][aria-selected="true"]`);
            const first = await picked.textContent();

            // When - one that is not here is chosen, and Return pressed in its name
            await page.locator(SHEET).getByRole('option', { name: /xcode/iu }).click();
            await textIn(page, [SHEET, 'size unknown']);
            await shown(page, '[data-spawn="fetches"]:enabled');
            await page.waitForTimeout(STANDS);
            await page.locator(SHEET).getByRole('textbox').first().press('Enter');
            const onto = await page.evaluate(
                () => document.querySelector<HTMLElement>(':focus')?.dataset.spawn,
            );
            const closing = await page.locator(`${SHEET} .ticks`).count();
            await page.context().close();

            // Then - it opened on the one that is here, and Return only went to the button
            expect(first).toContain('Ubuntu 24.04');
            expect([onto, closing]).toStrictEqual(['fetches', 0]);
        },
    );

    test.each(ENGINES)(
        'health names the machine of each column, in $engine',
        async ({ engine }) => {
            // Given - the checks of every machine
            const page = await windowOn(website, engine, {
                query: '',
                route: 'overview/health',
                width: 1440,
            });
            await shown(page, '.mtx .kh');
            const heads = await page.locator('.mtx .kh').allInnerTexts();
            await page.context().close();

            // Then - no head is a bare drawing, and no two are the same
            expect(heads.length).toBeGreaterThan(3);
            expect(heads.filter((one) => one.trim() === '')).toStrictEqual([]);
            expect(new Set(heads).size).toBe(heads.length);
        },
    );

    test.each(ENGINES)(
        'a journal of a thousand lines draws what is seen, a repeated act once, and the rest on demand, in $engine',
        async ({ engine }) => {
            // Given - an engine in use for months
            const page = await windowOn(website, engine, {
                query: 'real&long',
                route: 'journal',
                width: 1440,
            });
            const rows = page.locator('.recorded');
            await shown(page, '.recorded');
            const first = await rows.count();
            const again = await rows.filter({ hasText: '9 times' }).count();

            // When - the owner goes to its end
            await rows.last().scrollIntoViewIfNeeded();
            await shown(page, '.recorded', first);
            await page.context().close();

            // Then - it opened short, and went on
            expect(first).toBeLessThanOrEqual(80);
            expect(again).toBeGreaterThan(0);
        },
    );

    test.each(ENGINES)(
        'every tab of a machine is as wide as the others, in $engine',
        async ({ engine }) => {
            // Given - a machine in a wide window
            const page = await windowOn(website, engine, {
                query: '',
                route: 'machine/domekitchen-linux/overview',
                width: 1440,
            });
            const widths: (readonly [string, number])[] = [];
            for (const tab of TABS) {
                await go(page, `machine/domekitchen-linux/${tab}`);
                await shown(page, `[data-tab="${tab}"][aria-selected="true"]`);
                await shown(page, '.in .blk');
                const block = page.locator('.in .blk').first();
                await focusOf(page);
                widths.push([
                    tab,
                    await block.evaluate((one) => Math.round(one.getBoundingClientRect().width)),
                ]);
            }
            await page.context().close();

            // Then - one width for all
            const [first] = widths;
            expect(widths).toStrictEqual(widths.map(([tab]) => [tab, first?.[1]]));
        },
    );

    test.each(ENGINES)(
        'what can be spawned is one column of marks and one of names, in $engine',
        async ({ engine }) => {
            // Given - a sheet whose choices have a drawing or an initial
            const asked = { query: 'real', route: 'machines', width: 1440 };
            const page = await windowOn(website, engine, asked);
            const main = page.locator('main');
            await main
                .getByRole('button', { name: /^Spawn/u })
                .first()
                .click();
            const names = page.locator(`${SHEET} [role="option"] .tx`);
            await shown(page, `${SHEET} [role="option"] .tx`);
            const starts = await names.evaluateAll((all) =>
                all.map((one) => Math.round(one.getBoundingClientRect().left)),
            );
            const said = await names.allInnerTexts();
            await page.context().close();

            // Then - every name starts at one place, and a system has its maker's spelling
            expect(new Set(starts).size).toBe(1);
            expect(said).toStrictEqual(expect.arrayContaining(['macOS', 'macOS Xcode']));
        },
    );

    test.each(ENGINES)(
        'a machine says its load in one word on every engine, in $engine',
        async ({ engine }) => {
            // Given - a machine of the demo, then one an engine measures
            const said: string[][] = [];
            for (const [query, machine] of [
                ['', 'domekitchen-linux'],
                ['real', 'dev'],
            ] as const) {
                const route = `machine/${machine}/overview`;
                const page = await windowOn(website, engine, { query, route, width: 1440 });
                await shown(page, '[data-widget="cpu"] .strained');
                const tile = page.locator('[data-widget="cpu"]');
                const verdicts = await tile.locator('.strained').count();
                said.push([(await tile.locator('.wt').textContent()) ?? '', String(verdicts)]);
                await page.context().close();
            }

            // Then - the same tile, with its verdict
            expect(said).toStrictEqual([
                ['Load', '1'],
                ['Load', '1'],
            ]);
        },
    );
});
