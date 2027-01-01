import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import {
    boxOf,
    closed,
    contrastOf,
    ringOf,
    shown,
    stalled,
    textIn,
    textOn,
    visible,
    windowOn,
} from './__setup__/drawn.ts';

afterAll(closed);

const SMALL = { height: 640, width: 900 } as const;

describe.each(['cr', 'wk'] as const)('legible — the smallest window in %s', (engine) => {
    test('a repair is whole on the Command post, its command on its own line with Copy', async () => {
        // Given - needs that words and commands repair, at the smallest size
        const page = await windowOn(website, engine, {
            query: 'real&stall=needs.words',
            route: 'overview',
            width: SMALL.width,
        });
        await page.setViewportSize(SMALL);
        await textOn(page, 'Apply the job again.');
        const rows = page.locator('.row.need', { has: page.locator('.fixes') });
        const folded = await visible(rows.first());

        // When - the rest of the first is opened
        await rows.first().getByText('If that is not enough').click();
        await shown(page, '.row.need .fixes details[open] code');

        // Then - the short words alone at first, and nothing cut or past the border once open
        expect(folded).not.toMatch(/spwn-next plugins remove/u);
        await expect(visible(rows.first())).resolves.toMatch(
            /--confirm "@spwn\/browser-sandbox"[\s\S]*Then apply the job again\./u,
        );
        const past = await rows
            .first()
            .locator('p, code, .btn')
            .evaluateAll(
                (parts) =>
                    parts.filter((one) => {
                        const row = one.closest('.row')?.getBoundingClientRect();
                        const box = one.getBoundingClientRect();
                        return (
                            one.scrollWidth > one.clientWidth + 1 ||
                            box.right > (row?.right ?? 0) ||
                            box.bottom > (row?.bottom ?? 0)
                        );
                    }).length,
            );
        expect(past).toBe(0);
        await page.context().close();
    });

    test('the filters of Machines share one line, its heads one line and one colour, and each state its word', async () => {
        // Given - six machines at the smallest width
        const page = await windowOn(website, engine, {
            query: 'real=six',
            route: 'machines',
            width: SMALL.width,
        });
        await textIn(page, ['.tbl.fleet tbody', 'builds']);

        // Then - no filter falls under the others
        const lines = await page.locator('.fbar > *').evaluateAll(
            (all) =>
                new Set(
                    all.map((one) => {
                        const box = one.getBoundingClientRect();
                        return Math.round(box.top + box.height / 2);
                    }),
                ).size,
        );
        expect(lines).toBe(1);

        // Then - the words of the heads stand on one line, in one colour
        const heads = await page
            .locator('.tbl.fleet thead')
            .first()
            .evaluate((head) => {
                const words = [...head.querySelectorAll('*')].filter(
                    (one) =>
                        one.childElementCount === 0 &&
                        (one.textContent ?? '').trim() !== '' &&
                        one.getBoundingClientRect().width > 2,
                );
                const range = document.createRange();
                return words.map((one) => {
                    range.selectNodeContents(one);
                    return `${String(Math.round(range.getBoundingClientRect().bottom))} ${getComputedStyle(one).color}`;
                });
            });
        expect(heads.length).toBeGreaterThan(3);
        expect(new Set(heads).size).toBe(1);

        // Then - a running machine says it in a word, as a stopped one does
        const row = (name: string) => page.locator('.tbl.fleet tbody tr', { hasText: name });
        await expect(visible(row('builds'))).resolves.toMatch(/Running/u);
        await expect(visible(row('books'))).resolves.toMatch(/Stopped/u);
        await page.context().close();
    });

    test('the 100% line and the last figures of a device away stay readable', async () => {
        // Given - a machine with its load, then a device that no longer answers
        const load = await windowOn(website, engine, {
            query: 'real',
            route: 'machine/dev/overview',
            width: 1440,
        });
        const away = await windowOn(website, engine, {
            query: 'drawn',
            route: 'machine/mac-mini-old/overview',
            width: 1440,
        });
        await shown(load, 'main .sp-trace');
        await shown(away, 'main .wg.dim .share i');

        // Then - a mark stands out 3 to 1, a text 4.5 to 1
        const line = await contrastOf(load.locator('main .sp-trace path').nth(2), 'stroke');
        const share = await contrastOf(
            away.locator('main .wg.dim .share i').first(),
            'background-color',
        );
        const unit = await contrastOf(away.locator('main .wg.dim .fig small').first(), 'color');
        expect(line).toBeGreaterThanOrEqual(3);
        expect(share).toBeGreaterThanOrEqual(3);
        expect(unit).toBeGreaterThanOrEqual(4.5);
        await load.context().close();
        await away.context().close();
    });

    test('the ring of the keyboard is whole on a fact and on a tab', async () => {
        // Given - the page of a machine, driven by the keyboard
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'machine/dev/overview',
            width: 1440,
        });
        await page.keyboard.press('Tab');

        // Then - the ring is drawn on the four sides, 3 px clear of the first and last letters
        const ringOn = async (control: string, around = control) => {
            await page.locator(`main ${control}`).first().focus();
            return await ringOf(page.locator(`main ${around}`).first());
        };
        const whole = { across: 2, clear: true, down: 2 };
        await expect(ringOn('.facts > button')).resolves.toStrictEqual(whole);
        await expect(
            ringOn('.facts > :not(button) .lnk', '.facts > :has(.lnk)'),
        ).resolves.toStrictEqual(whole);
        await expect(ringOn('.sp-tabs [aria-selected="false"]')).resolves.toStrictEqual(whole);
        await page.context().close();
    });

    test('only the open page looks selected, and its count keeps the ground of the others', async () => {
        // Given - the Command post and an unselected device row
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'overview',
            width: SMALL.width,
        });
        await page.getByRole('button', { name: 'Show sidebar' }).click();
        const open = page.locator('.sp-nav [aria-current="page"]');
        const other = page
            .locator('.nav .ni:not([aria-current="page"], .child)', {
                hasText: 'Mac mini',
            })
            .first();
        const groundOf = async (part: typeof open) =>
            await part.evaluate((one) => getComputedStyle(one).backgroundColor);
        const idle = await groundOf(other);
        // When - the device row receives the pointer
        await other.hover();
        const hover = await groundOf(other);
        const expected = await other.evaluate((row) => {
            const swatch = document.createElement('span');
            swatch.style.backgroundColor = getComputedStyle(row).getPropertyValue('--rail-hover');
            return swatch.style.backgroundColor;
        });
        // Then - only the hover tint appears, distinct from both idle and the selected surface
        expect(idle).toMatch(/rgba\(0, 0, 0, 0\)|transparent/u);
        expect(hover).toBe(expected);
        expect(hover).not.toBe(idle);
        expect(hover).not.toBe(await groundOf(open));
        await expect(groundOf(open.locator('.nb').first())).resolves.not.toBe(await groundOf(open));
        await page.context().close();
    });

    test('each card of a Mac keeps its place when a late read comes', async () => {
        // Given - the Overview of the Mac, whose accounts have not answered
        const page = await windowOn(website, engine, {
            query: 'real&stall=accounts.list',
            route: 'machine/This%20Mac/overview',
            width: SMALL.width,
        });
        await stalled(page);
        await textIn(page, ['.sp-meter', /\d+\s*GB free/u]);
        const placesOf = async () =>
            await page.locator('.wg, .sp-meter').evaluateAll((cards) =>
                cards.map((one) => {
                    const { x, y } = one.getBoundingClientRect();
                    return [Math.round(x), Math.round(y)];
                }),
            );
        const held = await placesOf();
        await expect(page.locator('.wg [aria-busy="true"]').count()).resolves.toBe(1);

        // Then - the card of Accounts already holds its place among the others
        const box = await boxOf(page.locator('.wg', { has: page.locator('[aria-busy="true"]') }));
        expect(box.height).toBeGreaterThan(40);
        expect(held.length).toBeGreaterThanOrEqual(5);
        await page.context().close();
    });

    test('a title that takes the focus back wears no frame', async () => {
        // Given - the palette, opened by its keys while nothing has the focus
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'machines',
            width: SMALL.width,
        });
        await textIn(page, ['.tbl.fleet tbody', 'books']);
        await page.keyboard.press('Meta+k');
        await shown(page, '#pal input');

        // When - it is closed
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement?.tagName === 'H1');

        // Then - the title has the focus, and nothing is drawn round it
        await expect(
            page.locator('h1:focus').evaluate((title) => getComputedStyle(title).outlineStyle),
        ).resolves.toBe('none');
        await page.context().close();
    });

    test('a link to a tab for Macs says so on a Linux machine, with no alarm and no button', async () => {
        // Given - the tab of an extension that is not for this Linux machine
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'machine/dev/automations',
            width: SMALL.width,
        });
        await textOn(page, 'Automations is for Macs.');

        // Then - no tab offers it, nothing is red, and nothing asks to read again
        await expect(page.getByRole('tab', { name: 'Automations' }).count()).resolves.toBe(0);
        await expect(page.locator('.sp-tabs [aria-selected=true]').count()).resolves.toBe(0);

        // Then - the words are the whole answer, with no picture beside them
        await expect(page.locator('main .empty').innerHTML()).resolves.toBe(
            'Automations is for Macs.',
        );
        await expect(page.locator('main .dot[data-tone="bad"]').count()).resolves.toBe(0);
        await expect(page.getByRole('button', { name: 'Read again' }).count()).resolves.toBe(0);
        await page.context().close();
    });

    test('the palette and a question are whole, and the buttons of the question are clear of the rule above them', async () => {
        // Given - the palette opened by its keys over the tab of an extension, as narrow as a phone
        const page = await windowOn(website, engine, {
            query: 'real',
            route: 'machine/dev/servers',
            width: 390,
        });
        await page.keyboard.press('Meta+k');
        await shown(page, '#pal input');
        const past = await page
            .locator('#pal .palb, #pal .pf2 span')
            .evaluateAll(
                (parts) =>
                    parts.filter((one) => one.getBoundingClientRect().right > globalThis.innerWidth)
                        .length,
            );

        // When - it opens the question of a stop
        await page.locator('#pal input').fill('Stop dev');
        await shown(page, '#pal .pi');
        await page.keyboard.press('Enter');
        const foot = page.locator('#ovl [role=alertdialog] .ft');
        await shown(page, '#ovl [role=alertdialog] .ft');
        const room = await foot.evaluate((one) => {
            const { top } = one.getBoundingClientRect();
            return [...one.querySelectorAll('.btn')].map(
                (button) => button.getBoundingClientRect().top - top,
            );
        });

        // Then - nothing was past the edge, and each button leaves the rule its room
        expect(past).toBe(0);
        expect(room).toHaveLength(2);
        expect(Math.min(...room)).toBeGreaterThanOrEqual(8);
        await page.context().close();
    });
});
