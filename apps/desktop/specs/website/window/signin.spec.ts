import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, textIn, turned } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import type { Engine } from './__setup__/measure.ts';
import { CLOCK } from './__setup__/state.ts';
import type { Width } from './__setup__/state.ts';

const SHEET = '#ovl .sheet';

const NOTICE = 'aside[aria-label="Action result"]';

const CODE = 'WDJB-MJHT';

const DRAWN = (['cr', 'wk'] as const).flatMap((engine) =>
    ([1440, 390] as const).map((width) => ({ engine, width })),
);

afterAll(closed);

// value: the accounts of a machine signed out of GitHub, its sign-in asked for and accepted, on a clock the story moves.
async function asked({ engine, width }: { readonly engine: Engine; readonly width: Width }) {
    const { errors, page } = await opened(await browserOf(engine), width);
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
    return { errors, page };
}

describe('signin', () => {
    test.each(DRAWN)(
        'the code is large, whole and first on the sheet, and gone once it is used, in $engine at $width',
        async (at) => {
            // Given - a sign-in whose code waits for its owner
            const { errors, page } = await asked(at);
            const code = page.locator(`${SHEET} .signin-code code`);
            const said = await code.textContent();
            const size = await code.evaluate((one) =>
                Number.parseFloat(getComputedStyle(one).fontSize),
            );
            const fits = await page
                .locator(SHEET)
                .evaluate((one) => one.scrollWidth <= one.clientWidth);
            const link = await page
                .locator(SHEET)
                .getByRole('link', { name: 'Open' })
                .getAttribute('href');
            const focused = await page.evaluate(() => document.activeElement?.textContent);

            // When - the provider goes on
            await page.clock.runFor(3000);
            await textIn(page, [SHEET, /signed in to GitHub/u]);
            const after = await page.locator('body').textContent();
            await page.context().close();

            // Then - what was drawn is the code and its page, and the end keeps neither
            expect([said, fits, link, focused]).toStrictEqual([
                CODE,
                true,
                'https://github.com/login/device',
                'Copy',
            ]);
            expect(size).toBeGreaterThanOrEqual(24);
            expect(after).not.toContain(CODE);
            expect(errors).toStrictEqual([]);
        },
    );

    test.each(DRAWN)(
        'a cancel ends the sign-in, says so and leaves, in $engine at $width',
        async (at) => {
            // Given - a sign-in whose code waits for its owner
            const { errors, page } = await asked(at);

            // When - it is cancelled
            await page.locator(SHEET).getByRole('button', { name: 'Cancel' }).click();
            // invariant: a notice stays under a pointer, and on a phone it is drawn where Cancel was: one left there holds it
            // invariant: whenever the browser tells the page what came under it.
            await page.mouse.move(0, 0);
            await page.clock.runFor(3000);
            await textIn(page, [SHEET, 'GitHub'], 'hidden');
            const notices = page.locator(NOTICE);
            const said = await notices.textContent();
            const alerts = await page.getByRole('alert').count();
            const after = await page.locator('body').textContent();
            await turned(page);
            await page.clock.runFor(7000);
            // invariant: its clock stands still from here, so what is waited for is the redraw of a notice whose time is
            // invariant: over, a task later: one that something held would never leave.
            await textIn(page, [NOTICE, 'Sign-in cancelled'], 'hidden');
            const left = await notices.count();
            await page.context().close();

            // Then - no code, the end said as no refusal, and nothing left of it
            expect(after).not.toContain(CODE);
            expect(said).toContain('Sign-in cancelled');
            expect([alerts, left]).toStrictEqual([0, 0]);
            expect(errors).toStrictEqual([]);
        },
    );

    test.each(DRAWN)(
        'an engine that dies over a cancel is said in the sheet, and never as a cancel that held, in $engine at $width',
        async ({ engine, width }) => {
            // Given - a sign-in of dev that waits at its page, its cancel asked
            const { errors, page } = await opened(await browserOf(engine), width);
            await page.goto(`${website.origin}/proof.html?real&signs#/machine/dev/accounts`);
            await page.locator('.sign-state', { hasText: 'GitHub' }).getByRole('button').click();
            await page
                .locator(SHEET)
                .getByRole('button', { name: /^Sign in/u })
                .click();
            await textIn(page, [SHEET, CODE]);
            await page.locator(SHEET).getByRole('button', { name: 'Cancel' }).click();
            await textIn(page, [SHEET, 'Cancelling…']);

            // When - the engine dies before it answers
            await page.evaluate(() => {
                globalThis.dispatchEvent(new Event('engine-dies'));
            });
            await textIn(page, ['body', /The engine stopped|Sign-in cancelled/u]);
            const sheets = await page.locator(SHEET).allTextContents();
            const body = await page.locator('body').textContent();
            await page.context().close();

            // Then - what ends in the machine is said, no code is left, and no cancel is claimed
            expect(sheets.join('')).toContain(
                'The engine stopped while signing in on dev. The sign-in ends on the machine too, in 15 minutes at most: do not use its code',
            );
            expect(body).not.toContain('Sign-in cancelled');
            expect(body).not.toContain(CODE);
            expect(errors).toStrictEqual([]);
        },
    );

    test.each(DRAWN)(
        'while its code waits, a sheet left leaves Stop and Restart offered, Delete closed while it runs, and a stop ends the sign-in, in $engine at $width',
        async ({ engine, width }) => {
            // Given - a sign-in of dev that waits at its page, its sheet left
            const { errors, page } = await opened(await browserOf(engine), width);
            await page.goto(`${website.origin}/proof.html?real&signs#/machine/dev/accounts`);
            await page.locator('.sign-state', { hasText: 'GitHub' }).getByRole('button').click();
            const asks = page.locator(SHEET).getByRole('button', { name: /^Sign in/u });
            await asks.click();
            await textIn(page, [SHEET, CODE]);
            await page.keyboard.press('Escape');
            await textIn(page, [SHEET, CODE], 'hidden');

            // When - the machine is stopped from its menu
            await page.getByRole('button', { name: /^More/u }).first().click();
            const offered = await page
                .locator('[role="menuitem"]:not(:disabled)')
                .allTextContents();
            await page.getByRole('menuitem', { name: 'Stop…' }).click();
            await page.locator('[aria-modal="true"]').getByRole('button', { name: 'Stop' }).click();
            await textIn(page, ['.headwrap', 'Stopped']);
            const after = await page.locator('body').textContent();
            await page.context().close();

            // Then - each act was offered, the machine is stopped, and no code is left
            expect(offered).toStrictEqual(expect.arrayContaining(['Restart…', 'Stop…']));
            expect(offered).not.toContain('Delete…');
            expect(after).not.toContain(CODE);
            expect(errors).toStrictEqual([]);
        },
    );
});
