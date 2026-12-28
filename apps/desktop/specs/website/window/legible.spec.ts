import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import {
    boxOf,
    closed,
    contrastOf,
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
        await textIn(page, ['.tbl.fleet tbody', 'support']);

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
        await expect(visible(row('support'))).resolves.toMatch(/Running/u);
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
        await shown(load, 'main .scale-line');
        await shown(away, 'main .wg.dim .share i');

        // Then - a mark stands out 3 to 1, a text 4.5 to 1
        const line = await contrastOf(load.locator('main .scale-line'), 'border-bottom-color');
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

        // Then - the ring is drawn on the four sides, across the middle and down it
        const sidesOf = async (control: string): Promise<readonly number[]> => {
            const item = page.locator(`main ${control}`).first();
            await item.focus();
            const box = await boxOf(item);
            const clip = {
                height: box.height + 12,
                width: box.width + 12,
                x: box.x - 6,
                y: box.y - 6,
            };
            const picture = await page.screenshot({ clip });
            return await item.evaluate(async (el, png) => {
                const bytes = Uint8Array.from(atob(png), (one) => one.codePointAt(0) ?? 0);
                const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                const canvas = new OffscreenCanvas(image.width, image.height);
                const pixels = canvas.getContext('2d');
                if (!pixels) {
                    throw new Error('Cannot read the drawn ring');
                }
                pixels.fillStyle = getComputedStyle(el).getPropertyValue('--focus');
                pixels.fillRect(0, 0, 1, 1);
                const ring = [...pixels.getImageData(0, 0, 1, 1).data];
                pixels.drawImage(image, 0, 0);
                const strokes = (across: boolean): number => {
                    const { data } = across
                        ? pixels.getImageData(0, Math.floor(image.height / 2), image.width, 1)
                        : pixels.getImageData(Math.floor(image.width / 2), 0, 1, image.height);
                    const on = Array.from({ length: data.length / 4 }, (_, at) =>
                        ring.every((value, i) => Math.abs(value - (data[at * 4 + i] ?? 0)) < 16),
                    );
                    return on.filter((one, at) => one && on[at - 1] !== true).length;
                };
                return [strokes(true), strokes(false)];
            }, picture.toString('base64'));
        };
        await expect(sidesOf('.facts button')).resolves.toStrictEqual([2, 2]);
        await expect(sidesOf('.tabs [aria-selected="false"]')).resolves.toStrictEqual([2, 2]);
        await page.context().close();
    });

    test('only the open page looks selected, and its count keeps the ground of the others', async () => {
        // Given - the Command post, with the pointer left on the row of a device
        const page = await windowOn(website, engine, {
            query: 'drawn',
            route: 'overview',
            width: SMALL.width,
        });
        const open = page.locator('.nav .ni[aria-current="page"]');
        const other = page
            .locator('.nav .ni:not([aria-current="page"], .child)', {
                hasText: 'Mac mini',
            })
            .first();
        await other.hover();
        const groundOf = async (part: typeof open) =>
            await part.evaluate((one) => getComputedStyle(one).backgroundColor);

        // Then - the pointed row has no ground, and the count stands out of the open one
        await expect(groundOf(other)).resolves.toMatch(/rgba\(0, 0, 0, 0\)|transparent/u);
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
        await textIn(page, ['.wg', /\d+\s*GB free/u]);
        const placesOf = async () =>
            await page.locator('.wg').evaluateAll((cards) =>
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
        await expect(
            page.locator('.uline').evaluate((one) => one.getBoundingClientRect().width),
        ).resolves.toBe(0);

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
