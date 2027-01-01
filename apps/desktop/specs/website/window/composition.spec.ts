import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import {
    boxOf,
    closed,
    edited,
    gone,
    shown,
    textIn,
    visible,
    windowOn,
} from './__setup__/drawn.ts';

afterAll(closed);

const FILE = 'library/%40yours%2Fweb-app';

type Page = Awaited<ReturnType<typeof windowOn>>;

// value: a plugin chosen in the Library from the page, by the keyboard alone.
const picked = async (page: Page): Promise<void> => {
    await page.getByRole('button', { name: 'Add a plugin', exact: true }).press('Enter');
    await page.getByRole('searchbox', { name: 'Search plugins' }).fill('postgresql-client');
    await page.locator('.picks button').first().press('Enter');
};

describe.each(['cr', 'wk'] as const)(
    'composition — what a Machinefile is made of in %s',
    (engine) => {
        const staged = async (composed: string, route = FILE, width = 1440) =>
            await windowOn(website, engine, { query: `real&composed=${composed}`, route, width });

        test('each part says where it comes from, and the text stays one click away', async () => {
            // Given - a file with a parent, a pack and plugins
            const page = await staged('rich');
            await textIn(page, ['.composed', 'Agent base']);

            // When - its text is asked for
            const before = await page.locator('.composed pre').count();
            await page.getByRole('button', { name: 'Show the text', exact: true }).press('Enter');
            await shown(page, '.composed pre');

            // Then - the parts name their file, and only those of this one can be removed
            const parts = await visible(page.locator('.composed .row.part'));
            expect(before).toBe(0);
            expect(parts).toMatch(/Claude Code\s+From Developer/u);
            expect(parts).toMatch(/Agent base\s+Brings jq, ripgrep\s+In this file/u);
            await expect(
                page
                    .getByRole('button', { name: /^Remove /u })
                    .evaluateAll((all) => all.map((one) => one.getAttribute('aria-label'))),
            ).resolves.toStrictEqual(['Remove Agent base', 'Remove Git', 'Remove Bun']);
            await expect(visible(page.locator('.composed pre'))).resolves.toContain('extends:');
            await page.context().close();
        });

        test('a plugin is added once its line and everything it touches were shown', async () => {
            // Given - a plugin chosen by the keyboard
            const page = await staged('rich');
            await picked(page);
            await shown(page, '.rewrites');

            // When - its plan is read, then written
            const plan = await visible(page.locator('.planned'));
            const before = await page
                .getByRole('button', { name: 'Remove PostgreSQL client' })
                .count();
            await page
                .getByRole('button', { name: 'Write to the file', exact: true })
                .press('Enter');
            await textIn(page, ['.composed .row.part', /PostgreSQL client/iu]);
            await gone(page, '.planned');

            // Then - the line, the files, the machines and the file nobody can read were named, and nothing was written before
            expect(plan).toMatch(/"@spwn\/postgresql-client"[^]*Web app, @yours\/web-app-nightly/u);
            expect(plan).toContain('dev, ios-build, books. Nothing changes there until you review');
            expect(plan).toContain('@machines/release-runner');
            expect(before).toBe(0);
            // Then - the focus is back on the button the change was opened from
            await expect(
                page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
            ).resolves.toBe('Add a plugin');
            await page.context().close();
        });

        test('a plugin is removed from its own row, after its plan', async () => {
            // Given - a file that lists Bun
            const page = await staged('rich');
            await shown(page, '.composed');

            // When - its row asks to remove it, and the plan is written
            await page.getByRole('button', { name: /^Remove Bun/u }).click();
            await shown(page, '.rewrites');
            const plan = await visible(page.locator('.planned'));
            await page.getByRole('button', { name: 'Write to the file', exact: true }).click();
            await gone(page, '[aria-label^="Remove Bun"]');

            // Then - it said that no machine loses it by this alone
            expect(plan).toContain('Nothing is uninstalled from a machine');
            await page.context().close();
        });

        test('a refusal is said in plain words, and nothing can be written', async () => {
            // Given - an engine that refuses the change
            const page = await staged('refused');

            // When - a plugin is chosen
            await picked(page);
            await shown(page, '.planned [role="alert"]');

            // Then - why, with no button that writes
            const said = await visible(page.locator('.planned'));
            expect(said).toMatch(/comes from the pack @spwn\/agent-base\. Nothing was written/u);
            await expect(
                page.getByRole('button', { name: 'Write to the file' }).count(),
            ).resolves.toBe(0);
            await page.context().close();
        });

        test('a file somebody changed meanwhile is read again, and the change asked again', async () => {
            // Given - a file another editor writes just before the plan is read
            const page = await staged('late');

            // When - a plugin is chosen
            await picked(page);
            await textIn(page, ['.planned .moved', /changed this file meanwhile/u]);

            // Then - what they wrote is on the page, and the change waits for a new press
            const parts = await visible(page.locator('.composed .row.part'));
            expect(parts).toContain('GitHub');
            expect(parts).not.toMatch(/PostgreSQL client/iu);
            await expect(
                page.getByRole('button', { name: 'Write to the file', exact: true }).count(),
            ).resolves.toBe(1);
            await page.context().close();
        });

        test('a file changed and put back is not waited for without end', async () => {
            // Given - a file another editor writes, then puts back to the very same text
            const page = await staged('returned');

            // When - a plugin is chosen
            await picked(page);
            await textIn(page, ['.planned .moved', /changed this file meanwhile/u]);

            // Then - the change is shown anew, by the name the Library gives the plugin, and waits for a press
            const plan = await visible(page.locator('.planned'));
            expect(plan).toContain('Add PostgreSQL client');
            await expect(
                page.getByRole('button', { name: 'Write to the file', exact: true }).count(),
            ).resolves.toBe(1);
            await page.context().close();
        });

        test('a file at fault says what is wrong without a command, and makes no machine', async () => {
            // Given - a file that names a plugin no source holds
            const page = await staged('fault');

            // When - its page is drawn
            await textIn(page, ['main h2', 'This file has a fault']);

            // Then - the fault and what can still be known, and the way out is a press
            const main = await visible(page.locator('main'));
            expect(main).toContain('@spwn/postgress');
            expect(main).toContain('Open the file in your editor');
            expect(main).not.toContain('spwn library');
            expect(main).toContain('Unknown until the file is repaired');
            await expect(
                page.getByRole('button', { name: 'Spawn this computer' }).isDisabled(),
            ).resolves.toBe(true);
            await page.context().close();
        });

        test('the file opens in the editor of its person, by its name alone', async () => {
            // Given - a file of theirs
            const page = await staged('simple');

            // When - the button is pressed
            await page
                .getByRole('button', { name: 'Open in your editor', exact: true })
                .press('Enter');

            // Then - the app is handed the name
            await edited(page);
            await expect(
                page.evaluate(() => document.documentElement.dataset.edited),
            ).resolves.toBe('@yours/web-app');
            await page.context().close();
        });

        test('a machine that differs leads to its own review, and no button applies to all', async () => {
            // Given - three machines that follow the file, of which one differs
            const page = await staged('simple');
            const review = page.getByRole('button', {
                name: 'Review the changes of dev',
                exact: true,
            });
            await shown(page, '[aria-label="Review the changes of dev"]');
            const buttons = await page.locator('main button').allInnerTexts();

            // When - its review is opened
            await review.press('Enter');

            // Then - on the page of that machine
            await page.waitForURL(/machine\/dev/u);
            expect(buttons.filter((one) => /apply/iu.test(one))).toStrictEqual([]);
            await page.context().close();
        });

        test('what a file gives is named on its page and before the machine is created', async () => {
            // Given - a file that lets its machines manage others, and protects them
            const page = await staged('giving');
            await textIn(page, ['.composed', 'machines:manage']);
            const main = await visible(page.locator('.composed'));

            // When - a machine is asked from it
            await page.getByRole('button', { name: 'Spawn this computer' }).click();
            await shown(page, '.giving li');

            // Then - both in plain words, in both places, each icon no taller than its line
            const sheet = await visible(page.locator('.giving'));
            const both =
                /create machines, and start, stop or delete the ones it made[^]*Protected from other machines/u;
            expect(main).toMatch(both);
            expect(sheet).toMatch(both);
            expect(sheet).toContain('Given as soon as you spawn it');
            const drawn = await page.locator('.giving svg').evaluateAll((all) =>
                all.map((one) => {
                    const style = getComputedStyle(one);
                    const quiet = document.createElement('i');
                    quiet.style.color = 'var(--t3)';
                    one.parentElement?.append(quiet);
                    const same = getComputedStyle(quiet).color === style.color;
                    quiet.remove();
                    return [style.width, style.height, style.display, same];
                }),
            );
            const icon = ['16px', '16px', 'block', true];
            expect(drawn).toStrictEqual([icon, icon]);
            const name = await boxOf(page.getByText('machines:manage', { exact: true }).last());
            expect(name.height).toBeLessThan(24);
            await page.context().close();
        });

        test('the sheet says the size the file writes, and what the click gives before its exact steps', async () => {
            // Given - a file with a size, a scope and the protection
            const page = await staged('giving');

            // When - a machine is asked from it
            await page.getByRole('button', { name: 'Spawn this computer' }).click();
            await shown(page, '.giving li');

            // Then - nothing known is called unknown, and the steps stand clear of the edges of the one card
            const plan = await visible(page.locator('.job-plan'));
            expect(plan).toMatch(/4 CPUs · 8\sGB memory · 40\sGB disk/u);
            expect(plan).not.toMatch(/size unknown|default size/u);
            expect(plan).toMatch(/Given as soon as you spawn it[^]*Exact steps/u);
            const [card, step] = [
                await boxOf(page.locator('.job-plan')),
                await boxOf(page.locator('.job-steps li').first()),
            ];
            expect(step.x - card.x).toBeGreaterThanOrEqual(16);
            await page.context().close();
        });

        test('what the click gives is in sight in the smallest window, above the button that gives it', async () => {
            // Given - the sheet of a file with a scope and the protection, at the smallest size
            const page = await staged('giving', FILE, 900);
            await page.setViewportSize({ height: 600, width: 900 });
            await page.getByRole('button', { name: 'Spawn this computer' }).click();

            // When - nothing is scrolled
            await shown(page, '.giving li');
            const last = await boxOf(page.locator('.giving li').last());
            const button = await boxOf(page.getByRole('button', { exact: true, name: 'Spawn it' }));

            // Then - the last gift ends above the line of the button
            expect(last.y).toBeGreaterThan(0);
            expect(last.y + last.height).toBeLessThan(button.y);
            await page.context().close();
        });

        test('how many machines is read on each choice, and the keyboard changes it', async () => {
            // Given - the sheet of a file
            const page = await staged('simple');
            await page.getByRole('button', { name: 'Spawn this computer' }).click();
            await shown(page, '[role="radiogroup"]');
            const choices = page.getByRole('radio');

            // When - the next number is chosen with an arrow
            const painted = await choices.evaluateAll((all) =>
                all.map((one) => getComputedStyle(one).backgroundColor),
            );
            await choices.first().press('ArrowRight');

            // Then - no box is painted over the numbers, and the second is the one marked
            expect(new Set(painted)).toStrictEqual(new Set(['rgba(0, 0, 0, 0)']));
            await expect(page.getByRole('radio', { name: '2' }).isChecked()).resolves.toBe(true);
            await page.context().close();
        });

        test('the composition starts in the first third of the page', async () => {
            // Given - a file with a parent, a pack and plugins
            const page = await staged('rich');

            // When - its page is drawn
            await shown(page, '.composed');

            // Then - its heading is one band
            const head = await boxOf(page.locator('main header.ph'));
            expect(head.height).toBeLessThan(80);
            await page.context().close();
        });

        test('the page of a machine says what it may do', async () => {
            // Given - a machine that was given a scope and the protection
            const page = await staged('giving', 'machine/dev/overview');

            // When - its overview is drawn
            await textIn(page, ['main h2', 'What it may do']);

            // Then - in the same words, each icon at its size
            const main = await visible(page.locator('main .given'));
            expect(main).toContain('create machines, and start, stop or delete the ones it made');
            expect(main).toContain('Only you can change or delete it');
            const icon = await boxOf(page.locator('main .given svg').first());
            expect([icon.width, icon.height]).toStrictEqual([16, 16]);
            await page.context().close();
        });

        test.each([900, 1440])('nothing is wider than the page at %i', async (width) => {
            // Given - the longest plan
            const page = await staged('rich', FILE, width);

            // When - it is drawn
            await picked(page);
            await shown(page, '.rewrites');

            // Then - the page does not scroll sideways
            const over = await page.evaluate(
                () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            );
            expect(over).toBe(0);
            await page.context().close();
        });
    },
);
