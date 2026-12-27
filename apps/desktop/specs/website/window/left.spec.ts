import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, leavable, textIn } from './__setup__/drawn.ts';

afterAll(closed);

type Page = Awaited<ReturnType<typeof leavable>>;

const SHEET = '[aria-modal="true"]';

type Held = {
    readonly at: string;
    readonly opens: (page: Page) => Promise<void>;
    readonly typed: string;
};

// value: each layer that holds the focus: how it is opened with the focus in it, and what is typed there.
const HELD: readonly Held[] = [
    {
        at: 'a sheet',
        opens: async (page) => {
            await page.locator('.sign-state', { hasText: 'GitHub' }).getByRole('button').click();
            await page.locator(SHEET).getByRole('button', { name: 'Cancel' }).focus();
        },
        typed: '',
    },
    {
        at: 'a field',
        opens: async (page) => {
            // value: only a stopped machine is deleted, so this one is stopped first.
            await page.getByRole('button', { name: /^More/u }).first().click();
            await page.getByRole('menuitem', { name: 'Stop…' }).click();
            await page.locator(SHEET).getByRole('button', { name: 'Stop' }).click();
            await textIn(page, ['.headwrap', 'Stopped']);
            await page.getByRole('button', { name: /^More/u }).first().click();
            await page.getByRole('menuitem', { name: 'Delete…' }).click();
            await page.locator(`${SHEET} input`).focus();
        },
        typed: 'dev',
    },
    {
        at: 'a list',
        opens: async (page) => {
            await page.keyboard.press('Meta+k');
            await page.locator('.high input').focus();
        },
        typed: 'dev',
    },
];

describe('left', () => {
    test.each(HELD)(
        'another application in front, then the window again: $at has its focus and its keys where they were',
        async ({ opens, typed }) => {
            // Given - a layer that holds the focus, with the first letter of what is typed in it
            const page = await leavable(website, 'real&signs#/machine/dev/accounts');
            await opens(page);
            const held = page.locator(':focus');
            const one = await held.elementHandle();
            await page.keyboard.type(typed.slice(0, 1));

            // When - another page is in front while the window is drawn again, then the window is
            const other = await page.context().newPage();
            await other.bringToFront();
            const [away, before] = await page.evaluate(() => {
                const was = [!document.hasFocus(), document.body.textContent] as const;
                globalThis.dispatchEvent(new Event('engine-news'));
                return was;
            });
            // value: a page behind draws no frame, so it is asked at a beat of its own.
            await page.waitForFunction((was) => document.body.textContent !== was, before, {
                polling: 50,
            });
            await page.bringToFront();
            const same = await one?.evaluate((it) => it === document.activeElement);
            await page.keyboard.type(typed.slice(1));
            const value = await one?.evaluate((it) =>
                it instanceof HTMLInputElement ? it.value : '',
            );
            await page.context().close();

            // Then - it was left, and what held the focus still does and heard the rest
            expect({ away, same, value }).toStrictEqual({ away: true, same: true, value: typed });
        },
    );
});
