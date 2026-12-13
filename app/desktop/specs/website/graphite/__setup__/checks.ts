import type { Locator, Page } from 'playwright';

import { FRAME } from './state.ts';

// value: the page column, which the word budgets and the overflow are read on.
const PAGE = '.pg';

// value: a page that is not built yet says so with this mark, and the checks read nothing on it.
export const UNBUILT = '[data-unbuilt]';

// value: the grids whose rows may not hold one card alone, and the cards they hold (the v9 proof's).
const GRIDS = '.pgrid, .shelves, .caps, .sums';
const CARDS = '.pcard, .capc, .stile';

// invariant: the v9 count of visible words: a text counts when its element is rendered, not transparent (the product
// invariant: of its opacities under 0.05), not hidden for a screen reader (`.vh-only`), and not inside an option, a
// invariant: script, a style or what `skip` names; a select counts its chosen option only.
/** The words a visitor sees inside `root`, the elements `skip` names left out. */
export async function words(page: Page, root = PAGE, skip = ''): Promise<number> {
    return await page.evaluate(
        ({ inside, left }) => {
            const top = document.querySelector(inside);
            if (top === null) {
                return 0;
            }
            const counted = (text: string | null | undefined): number =>
                (text ?? '').match(/\S+/gu)?.length ?? 0;
            const closed = `option, script, style, .vh-only${left === '' ? '' : `, ${left}`}`;
            const seen = (element: Element): boolean => {
                if (!element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
                    return false;
                }
                let opacity = 1;
                for (
                    let at: Element | null = element;
                    at !== null && at !== document.body;
                    at = at.parentElement
                ) {
                    opacity *= Number(getComputedStyle(at).opacity);
                }
                return opacity >= 0.05;
            };
            let count = 0;
            const walker = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
            for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
                const element = node.parentElement;
                if (element !== null && element.closest(closed) === null && seen(element)) {
                    count += counted(node.textContent);
                }
            }
            for (const select of top.querySelectorAll('select')) {
                if (select.checkVisibility()) {
                    count += counted(select.selectedOptions[0]?.textContent);
                }
            }
            return count;
        },
        { inside: root, left: skip },
    );
}

// value: "Mac" alone names a generic computer, which the window never says; it names a device only inside the
// value: device's own name ("Mac mini").
const GENERIC = /\bMac\b(?! mini)/u;

/** The first generic "Mac" the frame says, in its text, a title, an aria-label or the page's title, or none. */
export async function noGenericMac(page: Page): Promise<string | null> {
    const said = await page.evaluate((frame) => {
        const win = document.querySelector<HTMLElement>(frame) ?? document.body;
        const named = [...win.querySelectorAll('[title], [aria-label]')].map(
            (element) =>
                `${element.getAttribute('title') ?? ''} ${element.getAttribute('aria-label') ?? ''}`,
        );
        return [win.innerText, ...named, document.title].join(' | ');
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
        return (
            inside || document.documentElement.scrollWidth > globalThis.innerWidth + 1
        );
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
                    if (columns > 1 && row.length === 1 && only !== undefined) {
                        if (only.getBoundingClientRect().width < wide) {
                            lone.push(only.innerText.split('\n')[0] ?? '');
                        }
                    }
                }
            }
            return lone;
        },
        { cards: CARDS, grids: GRIDS },
    );
}

/** Whether the page is one a later lot has not built yet, which the checks skip. */
export async function unbuilt(page: Page): Promise<boolean> {
    return (await page.locator(UNBUILT).count()) > 0;
}

// invariant: every route a states file lists holds the v9 checks, each failure named by its check: an h1 renders, no
// invariant: error was printed or thrown, no generic "Mac" is said, nothing scrolls sideways, no card sits alone on a
// invariant: row of a grid, and the page shows no more words than its budget.
/** What fails on a drawn page by the v9 checks, each as one line; none when it holds them all. */
export async function failing(
    page: Page,
    asked: { readonly budget?: number; readonly errors: readonly string[] },
): Promise<string[]> {
    const failures: string[] = [];
    const h1 = await page.locator(`${FRAME} h1`).count();
    if (h1 === 0) {
        failures.push('h1: none renders');
    }
    if (asked.errors.length > 0) {
        failures.push(`errors: ${asked.errors.join(' / ')}`);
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

/**
 * A confirmation asked of the keyboard: the button that opens it, the selector of its sheet, the name of the
 * sheet's verb, the name to type when its act is dangerous (Delete, Rebuild, Unlink), and whether the act was
 * carried out.
 */
export type Confirmation = {
    readonly done: () => Promise<boolean>;
    readonly opener: Locator;
    readonly sheet: string;
    readonly typed?: string | undefined;
    readonly verb: string;
};

async function focused(locator: Locator): Promise<boolean> {
    return await locator.evaluate((element) => element === document.activeElement);
}

// invariant: ADR-023's keys: Escape cancels and gives the focus back to the opener; Enter confirms what is not
// invariant: dangerous; a dangerous act focuses its name field, keeps its verb disabled and ignores Enter until the
// invariant: name is typed, then Enter carries it out.
/** What breaks ADR-023's keyboard rules on a confirmation, each as one line; none when it keeps them all. */
export async function confirmKeys(page: Page, asked: Confirmation): Promise<string[]> {
    const failures: string[] = [];
    const sheet = page.locator(asked.sheet);
    await asked.opener.click();
    await sheet.waitFor();
    if (asked.typed !== undefined) {
        const field = sheet.locator('input').first();
        if (!(await focused(field))) {
            failures.push('typed: the name field is not focused');
        }
        const verb = sheet.getByRole('button', { exact: true, name: asked.verb });
        if (!(await verb.isDisabled())) {
            failures.push('typed: the verb can be pressed before the name is typed');
        }
    }
    await page.keyboard.press('Escape');
    if (await sheet.isVisible()) {
        failures.push('escape: the sheet stays open');
    }
    if (await asked.done()) {
        failures.push('escape: the act was carried out');
    }
    if (!(await focused(asked.opener))) {
        failures.push('escape: the focus did not return to the opener');
    }
    await asked.opener.click();
    await sheet.waitFor();
    if (asked.typed !== undefined) {
        await page.keyboard.press('Enter');
        if (!(await sheet.isVisible()) || (await asked.done())) {
            failures.push('typed: Enter carried out the act before the name was typed');
        }
        await page.keyboard.type(asked.typed);
    }
    await page.keyboard.press('Enter');
    if (await sheet.isVisible()) {
        failures.push('enter: the sheet stays open');
    }
    if (!(await asked.done())) {
        failures.push('enter: the act was not carried out');
    }
    return failures;
}
