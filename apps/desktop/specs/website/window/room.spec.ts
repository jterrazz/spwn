import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { overflows } from './__setup__/checks.ts';
import { boxOf, closed, shown, still, visible, whole, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

const ADVICE =
    'Open the browser on this machine once, let it finish its first run, close every window it opened, ' +
    'then check this again from here. If it still says so, install it again.';
const REFUSED =
    'Turn Spwn on in System Settings, under Privacy & Security, Local Network. ' +
    'Last checked 00:27. macOS gives no way to read it again without asking.';
const LONG = 'tmp-desktop7-build-of-the-whole-design-team';

describe.each(['cr', 'wk'] as const)('room — what gives way in %s', (engine) => {
    test('the resize handle tracks the straight edge of the floating sidebar', async () => {
        // Given - the sidebar has rounded corners and a margin around it
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'settings',
            width: 1440,
        });
        const rail = page.locator('#nav');
        const edge = page.getByRole('separator', { name: 'Sidebar width' });
        const before = await boxOf(rail);
        const radius = await rail.evaluate((node) =>
            Number.parseFloat(getComputedStyle(node).borderTopRightRadius),
        );

        // When - drag the middle of the visible edge and fine tune it by keyboard
        await page.mouse.move(before.x + before.width - 1, before.y + before.height / 2);
        await page.mouse.down();
        await page.mouse.move(before.x + before.width + 63, before.y + before.height / 2);
        await page.mouse.up();
        await edge.press('ArrowRight');
        await still(page);
        const after = await boxOf(rail);
        const hit = await boxOf(edge);
        await page.context().close();

        // Then - the hit area follows the border and leaves both curved corners clear
        expect(after.width).toBe(before.width + 80);
        expect(hit.x + hit.width / 2).toBe(after.x + after.width - 0.5);
        expect(hit.y).toBe(after.y + radius);
        expect(hit.height).toBe(after.height - 2 * radius);
    });

    test.each(['settings', 'machines', 'devices', 'library', 'extensions', 'journal', 'compose'])(
        'the page and toolbar share their edges in %s',
        async (route) => {
            // Given - enough room to expose conflicting page width limits
            const page = await windowOn(website, engine, {
                query: 'real&store',
                route,
                width: 1613,
            });
            await page.evaluate(() => {
                document.documentElement.classList.add('window-native');
            });
            await still(page);
            // When - compare the controls with the available page area
            const back = await boxOf(page.locator('[data-do="back"]'));
            const action = await boxOf(page.locator('.top .st-new'));
            const brand = await boxOf(page.locator('.spwn-brand'));
            const toggle = await boxOf(page.locator('.rail-switch'));
            const edges = await page.locator('.in').evaluate((node) => {
                const rect = node.getBoundingClientRect();
                const style = getComputedStyle(node);
                return [
                    rect.left + Number.parseFloat(style.paddingLeft),
                    rect.right - Number.parseFloat(style.paddingRight),
                ];
            });
            await page.context().close();
            // Then - changing page preserves the header grid and the native brand group
            expect(edges).toStrictEqual([back.x, action.x + action.width]);
            expect(toggle.x - brand.x - brand.width).toBe(12);
            expect(brand.y + brand.height / 2).toBe(toggle.y + toggle.height / 2);
        },
    );

    test('the actions of a machine drop below before its name is cut', async () => {
        // Given - a machine at 900, first under its short name, then under a long one
        const route = 'machine/tmp-desktop7-build/overview';
        const page = await windowOn(website, engine, { query: 'drawn', route, width: 900 });
        const name = page.locator('.mh h1');
        const acts = page.locator('.mh .acts');
        const short = await whole(name);
        await name.evaluate((element, long) => {
            element.textContent = long;
        }, LONG);
        const [under, below] = [await boxOf(name), await boxOf(acts)];

        // Then - the name is whole both times, and the actions stand under the long one
        expect([short, await whole(name)]).toStrictEqual([true, true]);
        expect(below.y).toBeGreaterThanOrEqual(under.y + under.height);
        await page.context().close();
    });

    test('the sentence of a need opens in its own row and hides no other', async () => {
        // Given - the needs of the Command post
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'overview',
            width: 900,
        });
        const rows = page.locator('.row.need');
        const verb = rows.first().locator('.btn').last();
        const before = await boxOf(verb);
        const at = await boxOf(rows.nth(1));

        // When - the pointer passes over the first, then rests on it until its sentence is open
        await rows.first().hover();
        const passing = await boxOf(rows.nth(1));
        await still(page);
        const [tip, next, after] = [
            await boxOf(rows.first().locator('.tip')),
            await boxOf(rows.nth(1)),
            await boxOf(verb),
        ];

        // Then - passing moves nothing; open, it ends above the next row, and the button has not moved
        expect(passing.y).toBe(at.y);
        expect(tip.height).toBeGreaterThan(0);
        expect(tip.y + tip.height).toBeLessThanOrEqual(next.y + 1);
        expect(after.y).toBe(before.y);
        await page.context().close();
    });

    test('a long value never breaks the title of its setting, and a dot stands clear of the words around it', async () => {
        // Given - a phone, a setting whose value is a whole key, and a computer on another version
        const asked = { query: 'drawn', width: 390 };
        const page = await windowOn(website, engine, { ...asked, route: 'extensions' });
        await page.locator('main').evaluate((main) => {
            main.innerHTML =
                '<details class="choice"><summary class="row"><span class="tx"><b><i>allowed</i></b></span>' +
                `<span class="now">${'ssh-ed25519-AAAA'.repeat(9)}</span><span class="chv"></span></summary></details>`;
        });
        const [row, title, value] = [
            await boxOf(page.locator('.choice > summary')),
            await boxOf(page.locator('.choice i')),
            await boxOf(page.locator('.choice .now')),
        ];
        await page.locator('.choice > summary').focus();
        const ring = await page
            .locator('.choice > summary')
            .evaluate((focused) => getComputedStyle(focused).outlineOffset);
        await page.context().close();
        const devices = await windowOn(website, engine, { ...asked, route: 'devices' });
        const spare = await devices
            .locator('.dev .dots i')
            .last()
            .evaluate((dot) => dot.clientWidth - dot.scrollWidth);

        // Then - the word is on one line, the value takes half the row at most, the ring is inside the row, and the dot fits
        expect.soft(ring).toBe('-2px');
        expect.soft(title.height).toBeLessThan(24);
        expect.soft(value.width).toBeLessThanOrEqual(row.width / 2);
        expect.soft(spare).toBeGreaterThanOrEqual(0);
        await devices.context().close();
    });

    test.each([1440, 1000, 900, 390])(
        'a permission with two presses reads across its row, at %s',
        async (width) => {
            // Given - Local Network as a launch after a refusal draws it
            const page = await windowOn(website, engine, {
                query: 'drawn',
                route: 'settings',
                width,
            });
            // invariant: the first row is drawn with the title, where the last one is only the last until a later read
            // invariant: draws another below it.
            const row = page.locator('.setrow').first();
            await row.evaluate((drawn, said) => {
                drawn.innerHTML =
                    `<div class="tx"><b>Local Network</b><span>${said}</span></div>` +
                    '<span class="st">Not allowed when last checked</span>' +
                    '<button class="btn sm pri">Open Privacy &amp; Security</button>' +
                    '<button class="btn sm">Check again</button>';
            }, REFUSED);
            const [around, words, last] = [
                await boxOf(row),
                await boxOf(row.locator('.tx')),
                await boxOf(row.locator('.btn').last()),
            ];
            await page.context().close();

            // Then - the words take the width of the row, and the presses stand under them, inside it
            expect.soft(words.width).toBeGreaterThan(around.width * 0.85);
            expect.soft(last.y).toBeGreaterThanOrEqual(words.y + words.height);
            expect.soft(last.x + last.width).toBeLessThanOrEqual(around.x + around.width);
        },
    );

    test.each([1440, 800, 390])(
        'a long advice keeps its distance from the edges of its row, at %s',
        async (width) => {
            // Given - a setting that is met by hand, and the longest sentence of what to do
            const route = 'machine/mac-mini/machinefile';
            const page = await windowOn(website, engine, { query: 'drawn', route, width });
            await shown(page, '.srow .sverb .btn');
            const verb = page.locator('.srow .sverb:has(.btn)').first();
            const row = page.locator('.srow').filter({ has: page.locator('.advice') });
            await verb.evaluate((cell, said) => {
                cell.innerHTML = `<span class="t3 small advice">${said}</span>`;
            }, ADVICE);
            const [around, words] = [await boxOf(row), await boxOf(row.locator('.advice'))];
            await page.context().close();

            // Then - there is room above, below and on both sides, and its lines are not a column of words
            const [end, below] = [around.x + around.width, around.y + around.height];
            expect.soft(words.y - around.y).toBeGreaterThanOrEqual(8);
            expect.soft(below - (words.y + words.height)).toBeGreaterThanOrEqual(8);
            expect.soft(words.x - around.x).toBeGreaterThanOrEqual(8);
            expect.soft(end - (words.x + words.width)).toBeGreaterThanOrEqual(8);
            expect.soft(words.width).toBeGreaterThan(around.width / 5);
        },
    );

    test('a device card keeps its figure on the line of a long name, and one away is a line', async () => {
        // Given - the devices of the Command post, the first under a long name
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'overview',
            width: 900,
        });
        const [here, away] = [page.locator('.capc').first(), page.locator('.capc.stale')];
        // invariant: the memory figure arrives after the name and takes space from it.
        const label = here.locator('.hd:has(.mono) b');
        await label.evaluate((element, long) => {
            element.textContent = long;
        }, LONG);
        const [name, figure] = [await boxOf(label), await boxOf(here.locator('.hd .mono'))];
        const [card, head] = [await boxOf(away), await boxOf(away.locator('.hd'))];

        // Then - the figure is beside the name, and the card away is no taller than its line
        await expect(visible(label)).resolves.toBe(LONG);
        expect(figure.x).toBeGreaterThanOrEqual(name.x + name.width);
        expect(Math.abs(figure.y + figure.height / 2 - (name.y + name.height / 2))).toBeLessThan(4);
        expect(card.height).toBeLessThanOrEqual(head.height + 33);
        await page.context().close();
    });

    test.each([
        ['machines', 1440],
        ['machines', 900],
        ['overview', 900],
    ] as const)('twenty machines fit %s at %i', async (route, width) => {
        // Given - a fleet of twenty machines
        const page = await windowOn(website, engine, { query: 'drawn&crowd', route, width });
        if (route === 'overview') {
            await page.getByRole('button', { name: 'Show sidebar' }).click();
        }
        const row = route === 'machines' ? 'main tbody .nbtn' : '.sp-machine-list .ni';

        // Then - the twentieth has its row, and nothing scrolls sideways
        await shown(page, row, 19);
        await expect(overflows(page)).resolves.toBe(false);
        await page.context().close();
    });

    test.each([
        ['accounts', 'ArrowLeft'],
        ['network', 'ArrowRight'],
    ] as const)(
        'the compact strip keeps %s and its keyboard neighbor visible',
        async (view, key) => {
            // Given - the selected extension in a narrow window
            const route = `machine/mac-mini/${view}`;
            const page = await windowOn(website, engine, { query: 'drawn', route, width: 390 });
            const strip = page.locator('.sp-tabs');
            const open = strip.locator('[aria-selected="true"]');
            await open.focus();
            const previous = await open.getAttribute('data-tab');
            await page.keyboard.press(key);
            await page.waitForFunction(
                (before) =>
                    document.querySelector<HTMLElement>('.sp-tabs [aria-selected=true]')?.dataset
                        .tab !== before,
                previous,
            );
            // Then - focus and selection stay together inside the strip
            const tab = await boxOf(open);
            const bounds = await boxOf(strip);
            expect(tab.x).toBeGreaterThanOrEqual(bounds.x);
            expect(tab.x + tab.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
            await expect(open.evaluate((one) => one.matches(':focus'))).resolves.toBe(true);
            await page.context().close();
        },
    );

    test('a device nothing was read for is a card of one line', async () => {
        // Given - the devices of the Command post, of which the engine reads the first alone
        const page = await windowOn(website, engine, {
            query: 'unserved',
            route: 'overview',
            width: 1440,
        });
        const bare = page.locator('.capc').nth(1);
        const [card, head] = [await boxOf(bare), await boxOf(bare.locator('.hd'))];

        // Then - no empty line under its name
        expect(card.height).toBeLessThanOrEqual(head.height + 33);
        await page.context().close();
    });

    test('on a phone no gauge of a machine moves with what another one lacks', async () => {
        // Given - twenty machines, most without a result of their checks, some with nothing measured at all
        const page = await windowOn(website, engine, {
            query: 'drawn&crowd',
            route: 'machines',
            width: 390,
        });
        await shown(page, 'main tbody .nbtn', 19);
        const gauges = await page.locator('main tbody tr').evaluateAll((rows) =>
            rows.map((row) =>
                [...row.querySelectorAll('.pmt')].map((one) => {
                    const { left, right } = one.getBoundingClientRect();
                    return [Math.round(left), Math.round(right)];
                }),
            ),
        );
        const measured = gauges.filter((row) => row.length === 3);
        const bare = gauges.filter((row) => row.length !== 3);
        const [first, , last] = measured[0] ?? [];
        const copy = page.locator('main tbody tr', { hasText: 'domekitchen-linux-02' });

        // Then - measured rows share three places, a bare one has one mark in their room, and a copy reads as its model
        expect(new Set(measured.map((row) => row.join(', '))).size).toBe(1);
        expect(bare.length).toBeGreaterThan(0);
        expect(bare).toStrictEqual(bare.map(() => [[first?.[0], last?.[1]]]));
        await expect(visible(copy)).resolves.not.toMatch(/\b0%/u);
        await page.context().close();
    });

    test('the search of Machines and its filters hold on one line, whatever page was open before', async () => {
        // Given - the Journal at 900, whose style stays, then Machines
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'journal',
            width: 900,
        });
        await page.getByRole('button', { name: 'Show sidebar' }).click();
        await page.locator('.sp-nav').getByText('Machines', { exact: true }).click();
        await shown(page, 'main .fbar.fleet');
        const middles = await page
            .locator('main .fbar')
            .first()
            .evaluate((bar) =>
                [...bar.children]
                    .filter((one) => one.getClientRects().length > 0)
                    .map((one) => {
                        const { height, top } = one.getBoundingClientRect();
                        return Math.round(top + height / 2);
                    }),
            );
        const wide = await page.evaluate(() => document.querySelectorAll('main .fbar').length);

        // Then - each stands at the height of the first
        expect([wide, middles.length > 1]).toStrictEqual([1, true]);
        expect(middles.every((one) => Math.abs(one - (middles[0] ?? 0)) <= 1)).toBe(true);
        await page.context().close();
    });

    test.each([
        ['drawn', 'devices'],
        ['real', 'devices'],
        ['drawn', 'overview/health'],
        ['drawn', 'machine/web-server/network'],
        ['drawn', 'machine/mac-mini/network'],
        ['drawn', 'library/gallery'],
        ['drawn', 'library/images'],
    ] as const)('on a phone no table of %s %s slides sideways', async (query, route) => {
        // Given - a page that holds a table, at the width of a phone
        const page = await windowOn(website, engine, { query, route, width: 390 });
        if (route === 'library/gallery') {
            await page.getByRole('button', { exact: true, name: 'Files' }).click();
        }

        // Then - the table, and each box it stands in, is as wide as what it holds
        const wide = await page
            .locator('main')
            .filter({ has: page.locator('.tbl, .sp-systems') })
            .evaluate((main) =>
                [...main.querySelectorAll('.tbl, .sp-systems, :has(.tbl, .sp-systems)')]
                    .filter((box) => box.clientWidth > 0 && box.scrollWidth > box.clientWidth + 1)
                    .map(
                        (box) =>
                            `${box.getAttribute('class')}: ${box.scrollWidth} in ${box.clientWidth}`,
                    ),
            );
        expect(wide).toStrictEqual([]);
        await page.context().close();
    });
});
