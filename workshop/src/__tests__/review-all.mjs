import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium, webkit } = createRequire(process.env.WORKSHOP_BROWSER_ROOT || import.meta.url)(
    'playwright',
);

const url = new URL('review.html', process.argv[2] || 'http://127.0.0.1:43768/').href;
function report(...words) {
    process.stdout.write(
        `${words.map((word) => (typeof word === 'string' ? word : JSON.stringify(word))).join(' ')}\n`,
    );
}

for (const engine of process.env.ONLY_WEBKIT ? [webkit] : [chromium, webkit]) {
    const b = await engine.launch();
    try {
        const errors = [];
        const page = await b.newPage({ viewport: { width: 1376, height: 900 } });
        page.setDefaultTimeout(3800);
        page.on('pageerror', (err) => errors.push(err.message));
        await page.goto(url);
        await page.locator('.ds-lead').waitFor();
        await page.evaluate(async () => {
            await document.fonts.ready;
        });
        const links = page.locator('.ds aside nav button');
        const count = await links.count();
        await page.screenshot({ path: `/tmp/spwn-workshop-${engine.name()}.png` });
        report(engine.name(), count, await page.locator('.ds-lead p').textContent());
        const summary = await page.locator('.ds-lead p').textContent();
        const expected = Number(summary.match(/(?<total>\d+) states/u)?.groups?.total);
        let drawings = 0;
        let frames = 0;
        for (let i = 1; i < count; i++) {
            const name = await links.nth(i).textContent();
            if (process.env.TRACE) {
                report(i, name);
            }
            await links.nth(i).scrollIntoViewIfNeeded();
            await links.nth(i).press('Enter');
            await page
                .waitForFunction(
                    (k) =>
                        document
                            .querySelectorAll('.ds aside nav button')
                            .item(k)
                            .getAttribute('aria-current') === 'page',
                    i,
                )
                .catch(async (error) => {
                    report(
                        i,
                        await page.evaluate(() => [
                            location.hash,
                            document.querySelector('[aria-current=page]')?.textContent,
                        ]),
                        errors,
                    );
                    throw error;
                });
            if (i === 1) {
                continue;
            }
            if (await page.locator('.ds-flow').count()) {
                const frame = page.frameLocator('iframe');
                const selector =
                    frames < 2 ? '[role=dialog]' : '.in h1,.gd-sheet h1,.in .pg,.pg .in';
                const state = frames < 2 ? 'visible' : 'attached';
                await frame.locator(selector).first().waitFor({ state });
                frames++;
                continue;
            }
            await page.locator('.ds-variants button').first().waitFor();
            const variants = page.locator('.ds-variants button');
            const n = await variants.count();
            assert.ok(n > 0, name);
            for (let j = 0; j < n; j++) {
                await variants.nth(j).press('Enter');
                await page.waitForFunction(
                    (k) =>
                        document
                            .querySelectorAll('.ds-variants button')
                            .item(k)
                            ?.getAttribute('aria-pressed') === 'true',
                    j,
                );
                await page.waitForFunction(
                    () => document.querySelector('[data-render]')?.childNodes.length,
                );
                drawings++;
            }
        }
        await page.locator('.ds-brand').click();
        await page.locator('.ds-theme').click();
        await page
            .locator('.ds aside nav button')
            .filter({ hasText: /^Switch Row$/u })
            .click();
        await page.locator('[role=switch]').click();
        assert.equal(await page.locator('[role=switch]').getAttribute('aria-checked'), 'false');
        await page.getByText('Unavailable', { exact: true }).click();
        await page.locator('[role=switch][aria-disabled=true]').waitFor();
        await page.locator('.ds-brand').click();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.screenshot({ path: `/tmp/spwn-pocket-${engine.name()}.png` });
        assert.ok(
            await page.locator('main').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        );
        assert.equal(frames, 51);
        assert.equal(drawings, expected);
        report(engine.name(), drawings, 'states', frames, 'scenarios', errors.slice(0, 3));
        assert.deepEqual(errors, []);
    } finally {
        await b.close();
    }
}
