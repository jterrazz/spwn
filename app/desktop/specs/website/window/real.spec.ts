import type { Locator, Page } from 'playwright';
import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { opened } from './__setup__/measure.ts';

afterAll(closed);
async function visible(item: Locator): Promise<string> {
    const texts = await item.allInnerTexts();
    return texts.join(' ');
}
const MAC = 'machine/This%20Mac/';

describe.each(['cr', 'wk'] as const)('real — one Mac in %s', (engine) => {
    test.each([
        [
            'overview',
            /Nothing is checked[\s\S]*memory free/u,
            /in order|0\s*\/\s*0|Memory not read/u,
        ],
        ['overview/health', /Nothing is checked/u, /checked —/u],
        [`${MAC}overview`, /GitHub/u, /Nothing yet/u],
        [`${MAC}machinefile`, /follows no Machinefile/u, /Check now/u],
        [`${MAC}usage`, /Load/u, /Setting/u],
        [`${MAC}accounts`, /Signed in as alex/u, /Setting/u],
        [`${MAC}storage`, /392/u, /Setting/u],
        ['settings', /Open at login/u, /Show in the menu bar|Tell me when/u],
        ['extensions', /Open Activity/u, /engine call|Plugin settings/u],
        ['machines', /113\s*%/u, /Can't check/u],
        ['devices', /16\s*GB/u, /1 computer of yours run Spwn|—/u],
    ] as const)('reads %s with no levels', async (route, want, absent) => {
        // Given - the same incomplete answers as a first launch
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/${route}`);
        const main = page.locator('main');
        await page.locator('main').locator('h1').waitFor();
        await page.waitForFunction(
            ([pattern]) =>
                new RegExp(pattern ?? '', 'u').test(
                    document.querySelector('main')?.textContent ?? '',
                ),
            [want.source],
            { timeout: 3000 },
        );
        const said =
            route === 'machines' ? await visible(main.locator('tbody')) : await visible(main);
        // Then - no simulated health verdict, blank settings or dead controls
        expect(said).toMatch(want);
        expect(said).not.toMatch(absent);
        await page.context().close();
    });

    test('a single verdict leads into device readings', async () => {
        // Given - no declared checks
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/overview`);
        const main = page.locator('main');
        await page.locator('main').locator('.spark').nth(1).waitFor();
        // Then - one verdict, no redundant empty tile and both charts
        await expect(main.locator('.stile').count()).resolves.toBe(0);
        await expect(visible(main)).resolves.toContain('Rules');
        await expect(main.locator('.spark').count()).resolves.toBe(2);
        await page.context().close();
    });

    test('unknown processor counts keep the graph neutral', async () => {
        // Given - busy over 100 with no core count
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/${MAC}overview`);
        const main = page.locator('main');
        await page.locator('main').locator('.spark').nth(1).waitFor();
        // Then - two Overview graphs and no amber bars in Activity
        await expect(main.locator('.spark').count()).resolves.toBe(2);
        await page.locator('main').getByRole('tab', { name: 'Activity' }).click();
        await page.locator('main').locator('.chart .bars i').first().waitFor();
        await expect(main.locator('.chart').first().locator('.bars .hi').count()).resolves.toBe(0);
        await expect(
            main.getByRole('heading', { name: 'Load', exact: true }).count(),
        ).resolves.toBe(1);
        await expect(main.locator('.capacity-line').textContent({ timeout: 2000 })).resolves.toBe(
            '100%',
        );
        await expect(visible(main)).resolves.toContain('more work than');
        await page.context().close();
    });

    test('every installed extension has its icon', async () => {
        // Given - all four formerly unmapped names
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/${MAC}overview`);
        await page.locator('main').getByRole('tab', { name: 'Automations' }).waitFor();
        const icons = await Promise.all(
            ['Automations', 'Ports', 'Storage', 'Awake'].map(
                async (name) =>
                    await page.locator('main').getByRole('tab', { name }).locator('svg').count(),
            ),
        );
        // Then - one icon per tab
        expect(icons).toStrictEqual([1, 1, 1, 1]);
        await page.context().close();
    });

    test('card descriptions stay readable against Graphite', async () => {
        // Given - a secondary description on the card surface
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/library/gallery`);
        const result = await page
            .locator('.pcard .pd')
            .first()
            .evaluate((el) => {
                const style = getComputedStyle(el);
                return [
                    Number.parseFloat(style.fontSize),
                    Number.parseInt(style.getPropertyValue('--t4').trim().slice(1, 3), 16),
                ];
            });
        // Then - at least body size and readable even in the quietest shade
        expect(result[0]).toBeGreaterThanOrEqual(13);
        expect(result[1]).toBeGreaterThanOrEqual(150);
        await page.context().close();
    });

    test('automations survives a click and arrow navigation', async () => {
        // Given - an installed extension and a click
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/${MAC}overview`);
        const tab = page.getByRole('tab', { name: 'Automations' });
        await tab.click();
        await page.locator('main').getByText('Background jobs', { exact: true }).waitFor();
        // Then - actual jobs, and a return to the same tab by keyboard
        await expect(visible(page.locator('main'))).resolves.toContain('Background jobs');
        await tab.press('ArrowLeft');
        await page.keyboard.press('ArrowRight');
        await page.locator('main').getByText('Known apps').waitFor();
        await expect(tab.getAttribute('aria-selected')).resolves.toBe('true');
        await expect(visible(page.locator('main'))).resolves.toContain('Known apps');
        await page.context().close();
    });

    test.each([
        ['devices', `${MAC}overview`, 'Mac Mini'],
        ['choices', 'extensions', 'Extensions'],
        ['library', 'library/gallery', 'webdev'],
        ['images', 'library/images', 'ubuntu-24.04'],
    ])('a stalled %s read can be retried', async (name, route, ready) => {
        // Given - the first answer never arrives
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.clock.install();
        await page.goto(`${await originOf(website)}/proof.html?real&stall=${name}#/${route}`);
        await page.locator('main').waitFor();
        const bones = await page.locator('main .bones').count();
        await page.waitForLoadState('load');
        await page.clock.fastForward(6000);
        await page.locator('main .waiting').waitFor({ timeout: 3000 });
        // Then - a retry replaces the subscription and the page recovers
        expect(name !== 'devices' || bones > 0).toBe(true);
        await expect(visible(page.locator('main'))).resolves.toContain('taking longer');
        await page.locator('main').getByRole('button', { name: 'Try again' }).click();
        await page.locator('main .waiting').waitFor({ state: 'hidden', timeout: 3000 });
        await page
            .locator('main')
            .getByText(ready ?? '', { exact: false })
            .first()
            .waitFor({ timeout: 3000 });
        await expect(visible(page.locator('main'))).resolves.not.toContain('taking longer');
        await page.context().close();
    });

    test('leaving the Command post keeps a wide Library grid', async () => {
        // Given - the Command post styles are already loaded
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/overview`);
        await page.locator('main .spark').first().waitFor();
        await page.evaluate(() => {
            location.hash = '#/library/gallery';
        });
        // Then - four cards fit across the window, with their primary action visible
        const row = page.locator('.collection .pgrid').first();
        const columns = await row.evaluate(
            (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
        );
        expect(columns).toBeGreaterThanOrEqual(4);
        await expect(row.locator('.pf button').first().isVisible()).resolves.toBe(true);
        await page.context().close();
    });

    test('the first shelf has Machinefiles, then templates, and opens an exact file name', async () => {
        // Given - the image-first reply of the store
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/library/gallery`);
        const main = page.locator('main');
        await page.locator('main').locator('.pcard').first().waitFor();
        // Then - the first 24 cards are useful for starting a computer
        await expect(main.locator('.pcard').count()).resolves.toBe(24);
        await expect(main.locator('.pcard .pn').first().textContent()).resolves.toBe('webdev');
        await expect(visible(main)).resolves.toMatch(
            /Machinefiles[\s\S]*project[\s\S]*Templates[\s\S]*spwn/iu,
        );
        await page.locator('main').getByRole('button', { name: 'Show the other 125' }).click();
        await expect(main.locator('.pcard .pn').last().textContent()).resolves.toBe('ubuntu-24.04');
        await page
            .locator('main')
            .getByRole('link', { name: 'agent-workspace', exact: true })
            .press('Enter');
        await page
            .locator('main')
            .getByRole('heading', { name: '@spwn/agent-workspace' })
            .waitFor();
        await expect(visible(main)).resolves.not.toContain('What the agent gets');
        await page.context().close();
    });

    test('journal actions are sentences by date with the original call on demand', async () => {
        // Given - a journal whose oldest calls predate target names
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/journal`);
        const main = page.locator('main');
        await page.locator('main').locator('.day').first().waitFor();
        // Then - technical details are folded and the Rule filter stays compact
        await expect(main.locator('.day').count()).resolves.toBe(3);
        await expect(visible(main)).resolves.toContain('Could not create a machine');
        await expect(visible(main)).resolves.not.toContain('machines.create');
        await expect(
            main.getByLabel('Rule', { exact: true }).evaluate((el) => el.clientWidth),
        ).resolves.toBeLessThan(380);
        await page.locator('main').locator('summary').first().press('Enter');
        await expect(visible(main)).resolves.toContain('machines.create');
        await page.context().close();
    });

    test('ports leads with listeners that need attention and folds local ones', async () => {
        // Given - thirty local ports and three other listeners
        const window = await opened(await browserOf(engine), 1440);
        const page: Page = window.page;
        await page.goto(`${await originOf(website)}/proof.html?real#/${MAC}network`);
        const main = page.locator('main');
        await page.locator('main').getByText('AirPlay (ControlCenter)').first().waitFor();
        // Then - the rest are available with the keyboard
        await expect(visible(main)).resolves.not.toContain('4336');
        await expect(visible(main)).resolves.toContain('30 local');
        await page.locator('main').locator('summary').press('Enter');
        await expect(visible(main)).resolves.toContain('4336');
        await page.context().close();
    });
});
