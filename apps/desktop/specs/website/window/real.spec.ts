import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import {
    closed,
    contrastOf,
    diskShown,
    preview,
    shown,
    stalled,
    textIn,
    textOn,
    turned,
    visible,
    waitingFor,
} from './__setup__/drawn.ts';

afterAll(closed);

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
        [
            `${MAC}accounts`,
            /Signed in as alex[\s\S]*npm[\s\S]*Signed out/u,
            /Setting|Could not be read/u,
        ],
        [`${MAC}storage`, /392/u, /Setting/u],
        ['settings', /Open at login/u, /Show in the menu bar|Tell me when/u],
        ['extensions', /Storage[\s\S]*Open on Mac Mini/u, /engine call|Plugin settings|May sleep/u],
        ['machines', /113\s*%/u, /Can't check/u],
        [
            'devices',
            /Apple M4 Pro[\s\S]*14 cores[\s\S]*64\s*GB[\s\S]*16\s*GB/u,
            /1 computer of yours run Spwn|—/u,
        ],
    ] as const)('reads %s with no levels', async (route, want, absent) => {
        // Given - the same incomplete answers as a first launch
        const page = await preview(website, engine, route);
        const main = page.locator('main');
        await shown(page, 'main h1');
        await textOn(page, route === 'overview' ? /memory free/u : want);
        const said =
            route === 'machines' ? await visible(main.locator('tbody')) : await visible(main);
        // Then - no simulated health verdict, blank settings or dead controls
        expect(said).toMatch(want);
        expect(said).not.toMatch(absent);
        await page.context().close();
    });

    test.each(['overview', 'machines', `${MAC}overview`])(
        'an unread sample with an old disk dates the disk on %s until recovery',
        async (route) => {
            // Given - the last good disk remains in the engine's next document
            const page = await preview(website, engine, route, 'disk.gap');
            const main = page.locator('main');
            const meter = route === 'machines';
            const disk = meter
                ? main.locator('.bm[aria-label^="Disk 60"]')
                : main.getByText(/40\s*GB free/u).first();
            const figure = async () =>
                meter ? await disk.getAttribute('aria-label') : await visible(main);
            const amount = meter ? /60\s*\/\s*100\s*GB/u : /40\s*GB free/u;
            await diskShown(page, meter, 'visible');
            await expect(figure()).resolves.toMatch(amount);
            await turned(page);
            await page.clock.fastForward(60_000);
            // Then - one missing minute, then a good measurement
            const old = meter
                ? (['main .bm.old[title*="last read"]', ''] as const)
                : (['main', /Last read \d\d:\d\d/u] as const);
            await textIn(page, old);
            await turned(page);
            await page.clock.fastForward(60_000);
            await textIn(page, old, 'hidden');
            await diskShown(page, meter, 'visible');
            await expect(figure()).resolves.toMatch(amount);
            await page.context().close();
        },
    );

    test('a single verdict leads into device readings', async () => {
        // Given - no declared checks
        const page = await preview(website, engine, `overview`);
        const main = page.locator('main');
        await shown(page, 'main .spark', 1);
        // Then - one verdict, no redundant empty tile and both charts
        await expect(main.locator('.stile').count()).resolves.toBe(0);
        await expect(visible(main)).resolves.toContain('Choose what Spwn does on its own');
        await expect(main.locator('.spark').count()).resolves.toBe(2);
        await page.context().close();
    });

    test('reported processors enable the overload warning without dividing load again', async () => {
        // Given - the current Mac has 14 logical cores and a peak of 243%
        const page = await preview(website, engine, `${MAC}usage`);
        await shown(page, 'main .chart .bars i');
        const load = page.locator('main .chart').first();
        // Then - only the capacity comparison needs the core count
        await expect(visible(load)).resolves.toMatch(/Peak 243\s*%/u);
        await expect(load.locator('.bars .hi').count()).resolves.toBeGreaterThan(0);
        await page.context().close();
    });

    test('unknown processor counts give no verdict and no line of a full machine', async () => {
        // Given - busy over 100 with no core count
        const page = await preview(website, engine, `${MAC}overview`, 'uncounted');
        const main = page.locator('main');
        await shown(page, 'main .sp-trace');
        // Then - two Overview graphs and no amber bars in Activity
        await expect(main.locator('[data-meter=cpu], [data-meter=ram]').count()).resolves.toBe(2);
        await page.locator('main').getByRole('tab', { name: 'Activity' }).click();
        await shown(page, 'main .chart .bars i');
        await expect(main.locator('.chart').first().locator('.bars .hi').count()).resolves.toBe(0);
        await expect(
            main.getByRole('heading', { name: 'Load', exact: true }).count(),
        ).resolves.toBe(1);
        const said = await visible(main);
        expect([
            await main.locator('.capacity-line').count(),
            said.includes('No verdict yet'),
            said.includes('more work than'),
        ]).toStrictEqual([0, true, false]);
        await page.context().close();
    });

    test('every installed extension has its icon', async () => {
        // Given - four extensions, each with an icon of its own
        const page = await preview(website, engine, `${MAC}overview`);
        await textOn(page, 'Automations');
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
        const page = await preview(website, engine, `library/gallery`);
        const text = page.locator('.pcard .pd').first();
        const size = await text.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
        const ratio = await contrastOf(text, 'color');
        // Then - the rendered body text meets AA on its card
        expect(size).toBeGreaterThanOrEqual(13);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
        await page.context().close();
    });

    test('automations survives a click and arrow navigation', async () => {
        // Given - an installed extension and a click
        const page = await preview(website, engine, `${MAC}overview`);
        const tab = page.getByRole('tab', { name: 'Automations' });
        await tab.click();
        await textOn(page, 'Background jobs');
        // Then - actual jobs, and a return to the same tab by keyboard
        await expect(visible(page.locator('main'))).resolves.toContain('Background jobs');
        await tab.press('ArrowLeft');
        await page.keyboard.press('ArrowRight');
        await textOn(page, 'Docker');
        await expect(tab.getAttribute('aria-selected')).resolves.toBe('true');
        await expect(visible(page.locator('main'))).resolves.toContain('Docker');
        await page.context().close();
    });

    test.each([
        ['engine.status', 'settings', 'Engine ready'],
        ['engine.judge', 'settings', 'Engine ready'],
        ['machines.list', `${MAC}overview`, 'Mac Mini'],
        ['activity.show', `${MAC}usage`, 'more work than'],
        ['accounts.list', `${MAC}overview`, 'GitHub'],
        ['settings.levels', 'extensions', 'Extensions'],
        ['library.list', 'library/gallery', 'webdev'],
        ['images.list', 'library/images', 'ubuntu-24.04'],
    ])('a stalled %s read can be retried', async (name, route, ready) => {
        // Given - the first answer never arrives
        const page = await preview(website, engine, route, name);

        if (name === 'activity.show') {
            await page.getByRole('button', { name: '6 min' }).click();
        }
        const bones = await page.locator('main .bones').count();
        await stalled(page);
        await turned(page);
        await page.clock.fastForward(6000);
        await waitingFor(page, 'visible');
        // Then - a retry replaces the subscription and the page recovers
        expect(name !== 'machines.list' || bones > 0).toBe(true);
        await expect(visible(page.locator('main'))).resolves.toContain('taking longer');
        await page.locator('main').getByRole('button', { name: 'Try again' }).click();
        await waitingFor(page, 'hidden');
        await textOn(page, ready ?? '');
        await expect(visible(page.locator('main'))).resolves.not.toContain('taking longer');
        await page.context().close();
    });

    test('a silent engine status refresh withdraws Engine ready from Settings and the shell', async () => {
        // Given - status succeeds once and the verdict keeps answering
        const page = await preview(website, engine, 'settings', 'status.refresh');
        await textOn(page, 'Engine ready');
        await turned(page);
        await page.clock.fastForward(10_000);
        await stalled(page);
        await turned(page);
        await page.clock.fastForward(4000);
        await waitingFor(page, 'visible');
        // Then - no stale readiness, one dated retry and a fresh status after expiry
        const body = page.locator('body');
        await expect(visible(body)).resolves.not.toContain('Engine ready');
        await expect(visible(body)).resolves.toContain('Last read at');
        await turned(page);
        await page.clock.fastForward(28_000);
        await textOn(page, 'The engine did not answer for all of this page.');
        await page.getByRole('button', { name: 'Try again' }).click();
        await waitingFor(page, 'hidden');
        await textOn(page, 'Engine ready');
        await page.context().close();
    });

    test('a reading that failed dates the last answer, and the next one comes back alone', async () => {
        // Given - the load is read, and the engine cannot measure it a minute later
        const page = await preview(website, engine, `${MAC}usage`, 'activity.refresh');
        const main = page.locator('main');
        await main.getByRole('button', { name: '6 min' }).click();
        await shown(page, 'main .chart', 1);
        const read = await visible(main.locator('.current-load'));
        await turned(page);
        await page.clock.fastForward(60_000);

        // Then - the last figure without a verdict, its hour, and nothing to press
        await textOn(page, /Last read \d\d:\d\d/u);
        const old = await visible(main.locator('.current-load'));
        expect(old).toMatch(/\d+\s*%/u);
        expect(old).not.toMatch(/No reading|—|Calm|Overloaded/u);
        await waitingFor(page, 'hidden');

        // Then - the reading after it is drawn with nobody asking
        await turned(page);
        await page.clock.fastForward(60_000);
        await textIn(page, ['main', /Last read \d\d:\d\d/u], 'hidden');
        expect(read).toMatch(/\d+\s*%/u);
        await expect(visible(main.locator('.current-load'))).resolves.toMatch(/\d+\s*%/u);
        await page.context().close();
    });

    test('a reading that failed dates the Machines load and both meters', async () => {
        // Given - Load, Memory and Disk were all read
        const page = await preview(website, engine, 'machines', 'activity.refresh');
        await textOn(page, /113\s*%/u);
        await turned(page);
        await page.clock.fastForward(60_000);

        // Then - each value says when it was read, never a dash, and the next reading comes back alone
        await shown(page, 'main .cpus.old[title*="last read"]');
        await expect(page.locator('main .bm.old[title*="last read"]').count()).resolves.toBe(2);
        const bar = page.locator('main .cpus.old .spark i:not(.gap)').first();
        await expect(contrastOf(bar, '--bar')).resolves.toBeGreaterThanOrEqual(3);
        const meter = page.locator('main .bm.old b').first();
        await expect(contrastOf(meter, 'background-color')).resolves.toBeGreaterThanOrEqual(3);
        await expect(visible(page.locator('main tbody'))).resolves.not.toMatch(/—/u);
        await turned(page);
        await page.clock.fastForward(60_000);
        await textIn(page, ['main .cpus.old', ''], 'hidden');
        await textOn(page, /113\s*%/u);
        await page.context().close();
    });

    test('leaving the Command post keeps a wide Library grid', async () => {
        // Given - the Command post styles are already loaded
        const page = await preview(website, engine, `overview`);
        await shown(page, 'main .spark');
        await page.evaluate(() => {
            location.hash = '#/library/gallery';
        });
        // Then - three full cards fit the shared page width without overflow or hidden actions
        const row = page.locator('.collection .pgrid').first();
        const layout = await row.evaluate((el) => {
            const widths = getComputedStyle(el)
                .gridTemplateColumns.split(' ')
                .map(Number.parseFloat);
            return {
                columns: widths.length,
                narrowest: Math.min(...widths),
                overflow: el.scrollWidth - el.clientWidth,
            };
        });
        expect(layout.columns).toBe(3);
        expect(layout.narrowest).toBeGreaterThanOrEqual(290);
        expect(layout.overflow).toBe(0);
        await expect(row.locator('.pf button').first().isVisible()).resolves.toBe(true);
        await page.context().close();
    });

    test('the first shelf has Machinefiles, then templates, and opens an exact file name', async () => {
        // Given - the image-first reply of the store
        const page = await preview(website, engine, `library/gallery`);
        const main = page.locator('main');
        await shown(page, 'main .pcard');
        // Then - the first 24 cards are useful for starting a computer
        await expect(main.locator('.pcard').count()).resolves.toBe(24);
        await expect(main.locator('.pcard .job-title').first().textContent()).resolves.toBe(
            'Developer',
        );
        await expect(visible(main)).resolves.toMatch(
            /Machinefiles[\s\S]*project[\s\S]*Templates[\s\S]*spwn/iu,
        );
        const more = main.getByRole('button', { name: /^Show the other [1-9]\d*$/u });
        const label = await more.textContent();
        const remaining = Number(label?.split(' ').at(-1));
        await more.click();
        const cards = main.locator('.pcard');
        const count = await cards.count();
        const last = await cards.locator('.job-title').last().textContent();
        expect({ count, last }).toStrictEqual({ count: 24 + remaining, last: 'Ubuntu 24.04' });
        await page
            .locator('main')
            .getByRole('link', { name: 'Agent workspace', exact: true })
            .press('Enter');
        await shown(page, 'main h1:text-is("Agent workspace")');
        await main
            .locator('summary')
            .filter({ hasText: /^Details$/u })
            .press('Enter');
        await shown(page, 'main dd:text-is("@spwn/agent-workspace")');
        await expect(visible(main)).resolves.not.toContain('What the machine gets');
        await page.context().close();
    });

    test('journal actions are sentences by date with the original call on demand', async () => {
        // Given - a journal whose oldest calls predate target names
        const page = await preview(website, engine, `journal`);
        const main = page.locator('main');
        await shown(page, 'main .day');
        // Then - technical details are folded and the Rule filter stays compact
        await expect(main.locator('.day').count()).resolves.toBe(3);
        await expect(visible(main)).resolves.toMatch(
            /Could not create Dev[\s\S]*Could not create a machine/u,
        );
        await expect(visible(main)).resolves.not.toContain('machines.create');
        await expect(
            main.getByLabel('Rule', { exact: true }).evaluate((el) => el.clientWidth),
        ).resolves.toBeLessThan(380);
        await page.locator('main').locator('summary').first().press('Enter');
        await textIn(page, ['main .recorded[open] pre', 'machines.create']);
        await page.context().close();
    });

    test('ports leads with listeners that need attention and folds local ones', async () => {
        // Given - thirty local ports and three other listeners
        const page = await preview(website, engine, `${MAC}network`);
        const main = page.locator('main');
        await textOn(page, 'AirPlay (ControlCenter)');
        // Then - the rest are available with the keyboard
        await expect(visible(main)).resolves.not.toContain('4336');
        await expect(visible(main)).resolves.toContain('30 local');
        await page.locator('main').locator('summary').press('Enter');
        await textOn(page, '4336');
        await page.context().close();
    });
});
