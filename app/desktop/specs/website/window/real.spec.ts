import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { opened } from './__setup__/measure.ts';

afterAll(closed);
const MAC = 'machine/This%20Mac/';

describe.each(['cr', 'wk'] as const)('one Mac in %s', (engine) => {
    test.each([
        ['overview', /Nothing is checked/u, /in order|0\s*\/\s*0|Memory not read/u],
        ['overview/health', /Nothing is checked/u, /checked —/u],
        [MAC + 'overview', /GitHub/u, /Nothing yet/u],
        [MAC + 'machinefile', /follows no Machinefile/u, /Check now/u],
        [MAC + 'usage', /CPU load/u, /Setting/u],
        [MAC + 'accounts', /Signed in as alex/u, /Setting/u],
        [MAC + 'storage', /392/u, /Setting/u],
        ['settings', /Open at login/u, /Show in the menu bar|Tell me when/u],
        ['extensions', /Open Activity/u, /engine call|Plugin settings/u],
        ['machines', /113\s*%/u, /Can't check/u],
        ['devices', /16\s*GB/u, /1 computer of yours run Spwn/u],
    ] as const)('reads %s with no levels', async (route, want, absent) => {
        // Given - the same incomplete answers as a first launch
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/' + route);
        const main = page.locator('main');
        await main.locator('h1').waitFor();
        await page.waitForFunction(
            ([pattern]) =>
                new RegExp(pattern ?? '', 'u').test(
                    document.querySelector('main')?.innerText ?? '',
                ),
            [want.source],
            { timeout: 3000 },
        );
        const said =
            route === 'machines' ? await main.locator('tbody').innerText() : await main.innerText();
        // Then - no simulated health verdict, blank settings or dead controls
        expect(said).toMatch(want);
        expect(said).not.toMatch(absent);
        if (route === MAC + 'usage')
            expect(await main.locator('.chart').first().locator('.bars .hi').count()).toBe(0);
        if (route === MAC + 'overview' || route === 'overview')
            expect(await main.locator('.spark').count()).toBeGreaterThanOrEqual(2);
        await page.close();
    });

    test('every installed extension has its icon', async () => {
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/' + MAC + 'overview');
        await page.getByRole('tab', { name: 'Automations' }).waitFor();
        for (const name of ['Automations', 'Ports', 'Storage', 'Awake']) {
            expect(await page.getByRole('tab', { name }).locator('svg').count()).toBe(1);
        }
        await page.close();
    });
    test('card descriptions stay readable against Graphite', async () => {
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/library/gallery');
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
        expect(result[0]).toBeGreaterThanOrEqual(13);
        expect(result[1]).toBeGreaterThanOrEqual(150);
        await page.close();
    });
    test('Automations survives a click and arrow navigation', async () => {
        // Given - an installed extension and a click
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/' + MAC + 'overview');
        const tab = page.getByRole('tab', { name: 'Automations' });
        await tab.click();
        await page.getByText('Background jobs', { exact: true }).waitFor();
        // Then - actual jobs, and a return to the same tab by keyboard
        expect(await page.locator('main').innerText()).toContain('Background jobs');
        await tab.press('ArrowLeft');
        await page.keyboard.press('ArrowRight');
        await page.getByText('Known apps').waitFor();
        expect(await tab.getAttribute('aria-selected')).toBe('true');
        expect(await page.locator('main').innerText()).toContain('Known apps');
        await page.close();
    });
    test.each([
        ['devices', MAC + 'overview', 'Mac Mini'],
        ['choices', 'extensions', 'Extensions'],
        ['library', 'library/gallery', 'webdev'],
        ['images', 'library/images', 'ubuntu-24.04'],
    ])('a stalled %s read can be retried', async (name, route, ready) => {
        // Given - the first answer never arrives
        const { page } = await opened(await browserOf(engine), 1440);
        await page.clock.install();
        await page.goto(
            (await originOf(website)) + '/proof.html?real&stall=' + name + '#/' + route,
        );
        await page.locator('main').waitFor();
        if (name === 'devices')
            expect(await page.locator('main .bones').count()).toBeGreaterThan(0);
        await page.waitForFunction(() => document.readyState === 'complete');
        await page.clock.fastForward(6000);
        await page.locator('main .waiting').waitFor({ timeout: 3000 });
        // Then - a retry replaces the subscription and the page recovers
        expect(await page.locator('main').innerText()).toContain('taking longer');
        await page.getByRole('button', { name: 'Try again' }).click();
        await page.locator('main .waiting').waitFor({ state: 'hidden', timeout: 3000 });
        await page
            .getByText(ready ?? '', { exact: false })
            .first()
            .waitFor({ timeout: 3000 });
        expect(await page.locator('main').innerText()).not.toContain('taking longer');
        await page.close();
    });
});

describe.each(['cr', 'wk'] as const)('finding things in %s', (engine) => {
    test('the first shelf has Machinefiles, then templates, and opens an exact file name', async () => {
        // Given - the image-first reply of the store
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/library/gallery');
        const main = page.locator('main');
        await main.locator('.pcard').first().waitFor();
        // Then - the first 24 cards are useful for starting a computer
        expect(await main.locator('.pcard').count()).toBe(24);
        expect(await main.locator('.pcard .pn').first().innerText()).toBe('webdev');
        expect(await main.innerText()).toMatch(
            /Machinefiles[\s\S]*project[\s\S]*Templates[\s\S]*spwn/iu,
        );
        await main.getByRole('button', { name: 'Show the other 125' }).click();
        expect(await main.locator('.pcard .pn').last().innerText()).toBe('ubuntu-24.04');
        await main.getByRole('link', { name: 'agent-workspace', exact: true }).press('Enter');
        await main.getByRole('heading', { name: '@spwn/agent-workspace' }).waitFor();
        expect(await main.innerText()).not.toContain('What the agent gets');
        await page.close();
    });
    test('Journal actions are sentences by date with the original call on demand', async () => {
        // Given - a journal whose oldest calls predate target names
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/journal');
        const main = page.locator('main');
        await main.locator('.day').first().waitFor();
        // Then - technical details are folded and the Rule filter stays compact
        expect(await main.locator('.day').count()).toBe(3);
        expect(await main.innerText()).toContain('Could not create a machine');
        expect(await main.innerText()).not.toContain('machines.create');
        expect(
            await main.getByLabel('Rule', { exact: true }).evaluate((el) => el.clientWidth),
        ).toBeLessThan(380);
        await main.locator('summary').first().press('Enter');
        expect(await main.innerText()).toContain('machines.create');
        await page.close();
    });
    test('Ports leads with listeners that need attention and folds local ones', async () => {
        // Given - thirty local ports and three other listeners
        const { page } = await opened(await browserOf(engine), 1440);
        await page.goto((await originOf(website)) + '/proof.html?real#/' + MAC + 'network');
        const main = page.locator('main');
        await main.getByText('AirPlay (ControlCenter)').first().waitFor();
        // Then - the rest are available with the keyboard
        expect(await main.innerText()).not.toContain('4336');
        expect(await main.innerText()).toContain('30 local');
        await main.locator('summary').press('Enter');
        expect(await main.innerText()).toContain('4336');
        await page.close();
    });
});
