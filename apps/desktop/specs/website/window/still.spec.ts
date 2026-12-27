import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, following, shown, visible, windowOn } from './__setup__/drawn.ts';
import type { Engine } from './__setup__/measure.ts';

afterAll(closed);

// value: a page of each kind, on a Mac with three machines whose engine answers.
const PAGES = [
    'overview',
    'overview/health',
    'overview/rules',
    'devices',
    'machines',
    'extensions',
    'journal',
    'library',
    'library/images',
    'library/webdev',
    'settings',
    'machine/this-mac/overview',
    'machine/this-mac/machinefile',
    'machine/this-mac/machines',
    'machine/books/overview',
    'machine/books/machinefile',
    'machine/dev/overview',
] as const;

type Page = Awaited<ReturnType<typeof windowOn>>;

// value: the longest the movements of an opening may last.
const OPENING = 5000;
// value: how long a window is watched before it is called still.
const WATCHED = 500;

// value: how far the clock of an open window is moved on, to see a movement that begins late.
const LATER = 12_000;

// value: has the engine of a kept window do one thing.
async function engineDoes(page: Page, does: string): Promise<void> {
    await page.evaluate((name) => {
        globalThis.dispatchEvent(new Event(`engine-${name}`));
    }, does);
}

// value: what moves in the window now, by name: a movement that ended and keeps its last picture moves nothing.
const moving = async (page: Page): Promise<readonly string[]> =>
    await page.evaluate(() =>
        document
            .getAnimations()
            .filter((one) => one.playState !== 'finished')
            .map((one) => ('animationName' in one ? String(one.animationName) : 'transition')),
    );

// value: what moves without an end and is drawn at each refresh of the screen, rather than a few times a second.
const smooth = async (page: Page): Promise<readonly string[]> =>
    await page.evaluate(() =>
        document
            .getAnimations()
            .filter((one) => one.effect?.getTiming().iterations === Infinity)
            .filter((one) =>
                one.effect instanceof KeyframeEffect
                    ? one.effect.getKeyframes().some(({ easing }) => !easing.startsWith('step'))
                    : true,
            )
            .map((one) => ('animationName' in one ? String(one.animationName) : 'transition')),
    );

// value: the movements under way ended, and none came after them.
async function rested(page: Page): Promise<void> {
    await page.waitForFunction(
        () => document.getAnimations().every((one) => one.playState === 'finished'),
        undefined,
        { timeout: OPENING },
    );
    await page.waitForTimeout(WATCHED);
}

// value: the start of Books, as the engine feeds it, is on the screen.
async function begun(page: Page): Promise<void> {
    await engineDoes(page, 'began');
    await shown(page, '.ghost.fill');
    await shown(page, '.tbl.fleet tbody tr:has-text("books") :text-is("Starting…")');
}

// value: the start of Books ended, and the ghost turned back.
async function ended(page: Page): Promise<void> {
    await engineDoes(page, 'ended');
    await shown(page, '.ghost.turned:not(.fill)');
    await page.waitForFunction(() => document.querySelector('.opchip') === null);
}

// value: the window with its machines listed, for a person who asked for less motion or not.
async function opened(
    engine: Engine,
    route: string,
    reducedMotion: 'no-preference' | 'reduce' = 'no-preference',
) {
    const page = await windowOn(website, engine, { query: 'real&kept=', route, width: 1440 });
    await page.emulateMedia({ reducedMotion });
    await page.clock.install();
    await page.reload();
    await following(page);
    await engineDoes(page, 'listed');
    return page;
}

describe.each(['cr', 'wk'] as const)('still — a window where nothing happens in %s', (engine) => {
    test.each(PAGES)('nothing moves on %s once it opened', async (route) => {
        // Given - the page open, nothing running, the movements of its opening ended
        const page = await opened(engine, route);
        await rested(page);

        // Then - nothing moves, and nothing has begun some seconds later
        await expect(moving(page)).resolves.toStrictEqual([]);
        await page.clock.runFor(LATER);
        await rested(page);
        await expect(moving(page)).resolves.toStrictEqual([]);
        await page.context().close();
    });

    test('a start moves the ghost and the row a few times a second', async () => {
        // Given - the machines at rest, then the start of Books
        const page = await opened(engine, 'machines');
        await rested(page);
        await begun(page);

        // Then - both move, and nothing moves at each refresh of the screen
        await expect(moving(page)).resolves.toStrictEqual(
            expect.arrayContaining(['gfill', 'pulse']),
        );
        await expect(smooth(page)).resolves.toStrictEqual([]);
        await page.context().close();
    });

    test('a start says itself in words', async () => {
        // Given - the start of Books, which the engine labels with the name of its call
        const page = await opened(engine, 'machines');
        await begun(page);

        // Then - the bar says it with its name, the row without the one beside it, and no name of a call is on the screen
        await expect(visible(page.locator('.opchip'))).resolves.toBe('Starting books');
        await expect(visible(page.locator('body'))).resolves.not.toContain('machines.');
        await page.context().close();
    });

    test('a start that ended leaves a still window', async () => {
        // Given - the start of Books, then its end and the one movement that says it
        const page = await opened(engine, 'machines');
        await begun(page);
        await ended(page);
        await rested(page);

        // Then - nothing moves
        await expect(moving(page)).resolves.toStrictEqual([]);
        await page.context().close();
    });

    test('a start moves nothing for a person who asked for less motion', async () => {
        // Given - reduced motion, and the start of Books
        const page = await opened(engine, 'machines', 'reduce');
        await begun(page);

        // Then - nothing moves while it runs
        await expect(moving(page)).resolves.toStrictEqual([]);
        await page.context().close();
    });
});
