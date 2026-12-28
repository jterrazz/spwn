import type { Locator, Page } from 'playwright';

import { textIn, turned } from './drawn.ts';

/** A sheet as a person opens it: its page, then what they press, or the words they choose in the palette. */
export type Opened = {
    readonly name: string;
    readonly chosen?: string;
    readonly pressed?: string;
    readonly query?: string;
    readonly route: string;
    // value: what is done on the page before the sheet can be opened.
    readonly first?: (page: Page) => Promise<void>;
    // value: what makes its Return ready, when it opens with nothing to answer.
    readonly filled?: (sheet: Locator, page: Page) => Promise<void>;
    // value: a sheet Return leaves alone: a menu, or a question still read.
    readonly mute?: true;
};

const FIND = 'Find or do (⌘K)';
const ASKED = '#ovl [role=alertdialog]';
const RAISED = ':is(#ovl, #pal) :is([aria-modal=true], [role=menu])';

export const SHEETS: readonly Opened[] = [
    { chosen: 'Stop dev', name: 'a question', route: 'machine/dev/overview' },
    {
        chosen: 'Delete dev',
        filled: async (sheet) => {
            await sheet.getByRole('textbox').fill('dev');
        },
        // value: only a stopped machine is deleted.
        first: async (page: Page) => {
            await page.getByRole('button', { name: /^More/u }).first().click();
            await page.getByRole('menuitem', { name: 'Stop…' }).click();
            await page.locator(ASKED).getByRole('button', { name: 'Stop' }).click();
            await textIn(page, ['.headwrap', 'Stopped']);
        },
        name: 'a question with a name to type',
        query: 'real&signs',
        route: 'machine/dev/overview',
    },
    {
        mute: true,
        name: 'a question still read',
        pressed: 'Make it a server…',
        query: 'real&stall=servers.enable',
        route: 'extensions/servers',
    },
    { chosen: 'Spawn here', name: 'the spawn of a machine', route: 'machine/dev/overview' },
    {
        chosen: 'Rename dev',
        filled: async (sheet) => {
            await sheet.getByRole('textbox').fill('Lab');
        },
        name: 'the new name of a machine',
        route: 'machine/dev/overview',
    },
    {
        chosen: 'Add a device',
        filled: async (sheet) => {
            await sheet.getByRole('textbox').fill('studio-two');
        },
        name: 'the pairing of a Mac',
        route: 'machine/dev/overview',
    },
    {
        filled: async (sheet) => {
            await sheet.getByRole('button', { exact: true, name: '05:00' }).click();
        },
        name: 'the hour of upkeep',
        pressed: 'Change…',
        route: 'overview/rules',
    },
    { name: 'the palette', pressed: FIND, route: 'machine/dev/overview' },
    {
        mute: true,
        name: 'a menu',
        pressed: 'More actions for dev',
        route: 'machine/dev/overview',
    },
];

/** The sheet on top, once it is drawn. */
export async function sheetOn(page: Page, { chosen, first, pressed }: Opened): Promise<Locator> {
    await first?.(page);
    const press = page.getByRole('button', { exact: true, name: pressed ?? FIND }).first();
    await press.click();
    if (chosen !== undefined) {
        await page.locator('#pal input').fill(chosen);
        await page.locator('#pal .pi').first().waitFor();
        await page.keyboard.press('Enter');
        await page.locator('#pal [aria-modal=true]').waitFor({ state: 'detached' });
    }
    await page.locator(RAISED).waitFor();
    return page.locator(RAISED);
}

/** What holds the focus: `inside` the sheet on top, or what does outside it. */
export const focusOf = async (page: Page): Promise<string> =>
    await page.evaluate(async (raised) => {
        // value: a sheet takes the focus back in the frame after it is drawn.
        await new Promise((resolve) => {
            requestAnimationFrame(() => {
                requestAnimationFrame(resolve);
            });
        });
        const active = document.activeElement;
        const isInside = document.querySelector(raised)?.contains(active) === true;
        return isInside ? 'inside' : (active?.outerHTML.slice(0, 80) ?? 'nothing');
    }, RAISED);

/** The focus fallen out of every control, as when the one that held it closes. */
export async function fallen(page: Page): Promise<void> {
    await page.evaluate(() => {
        if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
        }
    });
}

/** Whether the sheet on top left, or said something new, in the time a person waits for an answer. */
export async function answered(page: Page, before: null | string): Promise<boolean> {
    const isDone = async (): Promise<boolean> => {
        const now = page.locator(RAISED);
        return (await now.count()) === 0 || (await now.first().textContent()) !== before;
    };
    for (let tries = 0; tries < 20; tries += 1) {
        if (await isDone()) {
            return true;
        }
        await page.waitForTimeout(50);
    }
    return false;
}

export const isGone = async (page: Page): Promise<boolean> => {
    try {
        await page.locator(RAISED).waitFor({ state: 'detached', timeout: 1000 });
        return true;
    } catch {
        return false;
    }
};

// value: how long a question may be read, by the clock of the page, before it opens unread.
const SOON = 40;

// invariant: the clock of the page stands still but for that wait, so a slow machine draws late and never changes the
// invariant: answer: a question that needed one millisecond more, or an answer of the engine, would never be drawn.
/** Presses, then lets the page wait for its question and no longer: whether a sheet was drawn a moment sooner. */
export async function openedSoon(page: Page, press: Locator): Promise<boolean> {
    await page.clock.install();
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
    await press.evaluate((one) => {
        if (one instanceof HTMLElement) {
            one.click();
        }
    });
    await page.clock.runFor(SOON - 1);
    await turned(page);
    const isEarly = await page.locator(ASKED).isVisible();
    await page.clock.runFor(1);
    await textIn(page, [ASKED, 'Reading what it would do…']);
    return isEarly;
}

// value: every control of a page that shows a value of the engine; one closed to the window changes nothing.
const CONTROLS =
    'main .swt[role=switch]:not([aria-disabled=true], :disabled), main .rrow select:not(:disabled)';

// invariant: a page draws its title before it reads what its controls hold: counted then, there would be none to use.
/** How many controls the page has, once it has one: a page that has none never answers. */
export async function countOf(page: Page): Promise<number> {
    await page.locator(CONTROLS).first().waitFor();
    return await page.locator(CONTROLS).count();
}

/** What a control says it holds. */
export const heldBy = async (page: Page, at: number): Promise<string> =>
    await page
        .locator(CONTROLS)
        .nth(at)
        .evaluate((one) =>
            one instanceof HTMLSelectElement ? one.value : String(one.getAttribute('aria-checked')),
        );

/** A control used by the keyboard, a switch turned, a list set to On by its letter; whether it asked its question. */
export async function asks(page: Page, at: number): Promise<boolean> {
    const control = page.locator(CONTROLS).nth(at);
    await control.focus();
    const isList = await control.evaluate((one) => one instanceof HTMLSelectElement);
    await page.keyboard.press(isList ? 'o' : 'Space');
    try {
        await page.locator(ASKED).waitFor({ timeout: 2000 });
        return true;
    } catch {
        return false;
    }
}

// invariant: the Mac's web view gives no focus to a button, so a sheet can open and close while a list keeps its own:
// invariant: it then takes no news of a value set back under it.
export async function unfocusing(page: Page): Promise<void> {
    await page.evaluate(() => {
        HTMLButtonElement.prototype.focus = () => undefined;
    });
}

/** Whether the verb of the question on top, or its key, is still drawn as one that can be pressed. */
export async function lit(page: Page): Promise<readonly boolean[]> {
    return await page.locator(`${ASKED} .ft .btn.pri`).evaluate((verb) => {
        const open = document.createElement('i');
        open.style.background = 'var(--acc)';
        verb.before(open);
        const accent = getComputedStyle(open).backgroundColor;
        open.remove();
        const drawn = getComputedStyle(verb);
        const key = verb.querySelector('.kc') ?? verb;
        return [drawn.backgroundColor === accent, getComputedStyle(key).color !== drawn.color];
    });
}

/** The question left by its verb, or by Cancel, as when the verb is closed. */
export async function left(page: Page, by: 'Cancel' | 'yes'): Promise<void> {
    const buttons = page.getByRole('alertdialog').locator('.ft button');
    const isOpen = by === 'yes' && (await buttons.nth(1).isEnabled());
    await buttons.nth(isOpen ? 1 : 0).evaluate((one) => {
        if (one instanceof HTMLElement) {
            one.click();
        }
    });
    await page.locator(ASKED).waitFor({ state: 'detached' });
}

/** A sheet left open for as long as a Return must wait to answer it. */
export async function stood(page: Page): Promise<void> {
    await page.waitForTimeout(600);
}

/** Holds the clock the page stamps its events with, so presses made one after the other come at once however slow the machine; answers what lets it go. */
export async function heldPresses(page: Page): Promise<() => Promise<void>> {
    const own = await page.evaluateHandle(() => {
        const stamp = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp');
        const at = new Event('held').timeStamp;
        Object.defineProperty(Event.prototype, 'timeStamp', { configurable: true, get: () => at });
        return stamp;
    });
    return async () => {
        await own.evaluate((stamp) => {
            if (stamp !== undefined) {
                Object.defineProperty(Event.prototype, 'timeStamp', stamp);
            }
        });
    };
}

/** Whether the question of `chosen`, opened from the palette, is still open once Return was kept down on it for a second. */
export async function keptDown(page: Page, chosen: string): Promise<boolean> {
    await page.getByRole('button', { exact: true, name: FIND }).click();
    await page.locator('#pal input').fill(chosen);
    await page.locator('#pal .pi').first().waitFor();
    await page.keyboard.down('Enter');
    await page.locator(ASKED).waitFor();
    for (let at = 0; at < 12; at += 1) {
        await page.keyboard.down('Enter');
        await page.waitForTimeout(80);
    }
    await page.keyboard.up('Enter');
    return await page.locator(ASKED).isVisible();
}
