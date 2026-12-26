import type { Locator, Page } from 'playwright';

import { FRAME } from './state.ts';

// value: the page column, which the word budgets and the overflow are read on.
const PAGE = '.pg';

// value: the grids whose rows may not hold one card alone, and the cards they hold (the v9 proof's).
const GRIDS = '.pgrid, .shelves, .caps, .sums';
const CARDS = '.pcard, .capc, .stile';

// invariant: the v9 count of visible words: a text counts when its element is rendered, not transparent (the product
// invariant: of its opacities under 0.05), not hidden for a screen reader (`.vh-only`), and not inside an option, a
// invariant: script, a style or what `skip` names; a select counts its chosen option only.
function visibleWords(asked: { readonly inside: string; readonly left: string }): number {
    const top = document.querySelector(asked.inside) ?? document.createElement('div');
    const closed = ['option', 'script', 'style', '.vh-only', asked.left].filter(Boolean).join(', ');
    const { body } = document;
    const seen = (element: Element): boolean => {
        let opacity = element.closest(closed) === null ? 1 : 0;
        for (let at: Element | null = element; at !== null && at !== body; at = at.parentElement) {
            opacity *= Number(getComputedStyle(at).opacity);
        }
        return (
            opacity >= 0.05 &&
            element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
        );
    };
    const texts: string[] = [];
    const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const element = node.parentElement ?? top;
        texts.push(seen(element) ? (node.textContent ?? '') : '');
    }
    for (const select of top.querySelectorAll('select')) {
        texts.push(select.checkVisibility() ? (select.selectedOptions[0]?.textContent ?? '') : '');
    }
    return texts.join(' ').match(/\S+/gu)?.length ?? 0;
}

/** The words a visitor sees inside `root`, the elements `skip` names left out. */
export async function words(page: Page, root = PAGE, skip = ''): Promise<number> {
    return await page.evaluate(visibleWords, { inside: root, left: skip });
}

// value: "Mac" alone names a generic computer, which the window never says; it names a device only inside the
// value: device's own name ("Mac mini").
const GENERIC = /\bMac\b(?! mini)/u;

/** The first generic "Mac" the frame says, in its text, a title, an aria-label or the page's title, or none. */
export async function noGenericMac(page: Page): Promise<null | string> {
    const said = await page.evaluate((frame) => {
        const win = document.querySelector<HTMLElement>(frame) ?? document.body;
        const named = [...win.querySelectorAll('[title], [aria-label]')].map(
            (element) =>
                `${element.getAttribute('title') ?? ''} ${element.getAttribute('aria-label') ?? ''}`,
        );
        const texts: string[] = [];
        const walker = document.createTreeWalker(win, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
            texts.push(node.textContent ?? '');
        }
        return [texts.join(' '), ...named, document.title].join(' | ');
    }, FRAME);
    const found = GENERIC.exec(said);
    return found === null
        ? null
        : said.slice(Math.max(0, found.index - 40), found.index + 30).trim();
}

/** Whether the page column or the document scrolls sideways. */
export async function overflows(page: Page): Promise<boolean> {
    return await page.evaluate((column) => {
        const pg = document.querySelector(column);
        const inside = pg === null ? false : pg.scrollWidth > pg.clientWidth + 1;
        return inside || document.documentElement.scrollWidth > globalThis.innerWidth + 1;
    }, PAGE);
}

/** The cards that sit alone on a row of a grid of more than one column, unstretched, by their first line. */
export async function loneCards(page: Page): Promise<string[]> {
    return await page.evaluate(
        ({ cards, grids }) => {
            const lone: string[] = [];
            for (const grid of document.querySelectorAll<HTMLElement>(grids)) {
                const held = [...grid.querySelectorAll<HTMLElement>(cards)].filter(
                    (card) => card.offsetParent !== null,
                );
                const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
                const rows = new Map<number, HTMLElement[]>();
                for (const card of held) {
                    const top = Math.round(card.getBoundingClientRect().top);
                    rows.set(top, [...(rows.get(top) ?? []), card]);
                }
                const wide = grid.getBoundingClientRect().width * 0.6;
                for (const row of rows.values()) {
                    const only = row[0];
                    if (
                        columns > 1 &&
                        row.length === 1 &&
                        only !== undefined &&
                        only.getBoundingClientRect().width < wide
                    ) {
                        lone.push((only.textContent ?? '').trim());
                    }
                }
            }
            return lone;
        },
        { cards: CARDS, grids: GRIDS },
    );
}

// invariant: every route a states file lists holds the v9 checks, each failure named by its check: an h1 renders, no
// invariant: error was printed or thrown, no style sheet is drawn in the body (each is hoisted to the head, so none sits
// invariant: in the page column), no generic "Mac" is said, nothing scrolls sideways, no card sits alone on a row of a
// invariant: grid, and the page shows no more words than its budget.
/** What fails on a drawn page by the v9 checks, each as one line; none when it holds them all. */
export async function failing(
    page: Page,
    asked: { readonly budget?: number | undefined; readonly errors: readonly string[] },
): Promise<string[]> {
    const failures: string[] = [];
    const h1 = await page.locator(`${FRAME} h1`).count();
    if (h1 === 0) {
        failures.push('h1: none renders');
    }
    if (asked.errors.length > 0) {
        failures.push(`errors: ${asked.errors.join(' / ')}`);
    }
    if ((await page.locator('body style').count()) > 0) {
        failures.push('style: a sheet is drawn inside the page');
    }
    const mac = await noGenericMac(page);
    if (mac !== null) {
        failures.push(`mac: "${mac}"`);
    }
    if (await overflows(page)) {
        failures.push('overflow: the page scrolls sideways');
    }
    const lone = await loneCards(page);
    if (lone.length > 0) {
        failures.push(`lone: ${lone.join(', ')}`);
    }
    if (asked.budget !== undefined) {
        const count = await words(page);
        if (count > asked.budget) {
            failures.push(`words: ${String(count)} > ${String(asked.budget)}`);
        }
    }
    return failures;
}

// invariant: the tabs of a machine scroll under arrows of their own, so one past the edge is not lost; a table that
// invariant: scrolls has none, so it holds only when it is drawn whole.

/** What the window cuts: a control or a title past its edge or wider than its box, or a table wider than its place. */
export async function cut(page: Page): Promise<string[]> {
    return await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLElement>('button, a, input, select, h1, h2')];
        const tables = [...document.querySelectorAll('.tscroll')]
            .filter((one) => one.scrollWidth > one.clientWidth + 1)
            .map((one) => `TABLE ${one.scrollWidth} in ${one.clientWidth}`);
        const past = all
            .filter((one) => one.closest('[role="tablist"]') === null)
            .filter((one) => one.checkVisibility({ opacityProperty: true }))
            .filter((one) => {
                const { height, left, right, width } = one.getBoundingClientRect();
                const outside = left < -1 || right > globalThis.innerWidth + 1;
                const clipped = one.matches('.btn, h1') && one.scrollWidth > one.clientWidth + 1;
                return width > 0 && height > 0 && (outside || clipped);
            })
            .map((one) => `${one.tagName} ${one.textContent.trim()}`);
        return [...tables, ...past];
    });
}

// value: what the page says under one of its titles, line by line.
export async function under(page: Page, title: string, lines: string): Promise<readonly string[]> {
    const heading = page.getByRole('heading', { exact: true, name: title });
    return await page
        .locator('main section')
        .filter({ has: heading })
        .locator(lines)
        .allInnerTexts();
}

// value: what holds the pointer while it is open, the last one drawn on top of the others.
const LAYER =
    'dialog[open], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

// value: what a pointer presses, without the words of a screen reader and the link a keyboard alone brings in.
const CONTROLS =
    ':is(button, a[href], input, select, textarea, [role="menuitem"], [role="option"]):not(.skip, .vh-only, .vh-only *, [inert] *)';

// value: how many times a control still covered is looked at again, and how long apart, in milliseconds.
const TURNS = 20;
const APART = 20;

// value: the most controls Tab goes through in a state, past any page the window draws.
const TABS = 200;

// invariant: a control is reached when its middle stands in the window with nothing over it: scrolled to as far as its
// invariant: places scroll for a pointer, where the browser leaves it for a keyboard. A place that hides what overflows
// invariant: it is put back at its start: a person cannot scroll it.
function covered(one: Element | Element[], by: 'pointer' | 'tab'): boolean {
    if (Array.isArray(one)) {
        return one.some((control) => covered(control, by));
    }
    const shown = one.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    if (!shown || getComputedStyle(one).pointerEvents === 'none') {
        return false;
    }
    if (by === 'pointer') {
        one.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
        for (let at = one.parentElement; at !== null; at = at.parentElement) {
            if (/hidden|clip/u.test(getComputedStyle(at).overflowY)) {
                at.scrollTop = 0;
            }
        }
    }
    const box = one.getBoundingClientRect();
    const met = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const own = met !== null && (one.contains(met) || met.closest('label')?.contains(one) === true);
    return box.width > 1 && box.height > 1 && !own;
}

// value: the name of a control that stays covered, none of one that is reached.
async function hidden(control: Locator, by: 'pointer' | 'tab'): Promise<readonly string[]> {
    for (let turn = 0; await control.evaluate(covered, by); turn += 1) {
        if (turn === TURNS) {
            const name = await control.getAttribute('aria-label');
            return [name ?? (await control.textContent()) ?? 'one with no name'];
        }
        await control.page().waitForTimeout(APART);
    }
    return [];
}

/** The controls no scroll brings under the pointer, by their name; under an open layer, that layer alone is asked. */
export async function unreached(page: Page): Promise<string[]> {
    const layers = page.locator(LAYER).filter({ visible: true });
    const asked = (await layers.count()) === 0 ? page.locator('body') : layers.last();
    const controls = asked.locator(CONTROLS).filter({ visible: true });
    // value: check every control in one browser call. A covered control needs the live locators as the page moves.
    if (!(await controls.evaluateAll(covered, 'pointer' as const))) {
        return [];
    }
    const found: string[] = [];
    for (const control of await controls.all()) {
        found.push(...(await hidden(control, 'pointer')));
    }
    return found;
}

/** The controls Tab focuses where something else covers them, by their name, until it comes back to one it met. */
export async function unseen(page: Page): Promise<string[]> {
    const found: string[] = [];
    const focused = page.locator('*:focus');
    for (let pressed = 0; pressed < TABS; pressed += 1) {
        await page.keyboard.press('Tab');
        if ((await focused.count()) === 0) {
            continue;
        }
        const met = await focused.evaluate((one: HTMLElement) => {
            const before = one.dataset.tabbed !== undefined;
            one.dataset.tabbed = '';
            return before;
        });
        if (met) {
            break;
        }
        found.push(...(await hidden(focused, 'tab')));
    }
    return found;
}
