import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

function measure() {
    const toolbar = document.querySelector('.top');
    const actions = [...toolbar.querySelectorAll('button')]
        .map((button) => button.getBoundingClientRect())
        .filter((rect) => rect.width);
    const column = document.querySelector('.sp-allocation').getBoundingClientRect();
    const toggle = document.querySelector('.rail-switch');
    const collapsed = toggle?.getAttribute('aria-expanded') === 'false';
    const start = collapsed ? Math.max(column.left, 123) : column.left;
    return [
        Math.round(actions[0].left - start),
        Math.round(actions.at(-1).right - column.right),
        toolbar.scrollWidth - toolbar.clientWidth,
    ];
}

for (const engine of [webkit, chromium]) {
    const browser = await engine.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 2048, height: 900 } });
        await page.goto(`${process.argv[2]}?real&store#/machines`);
        await page.locator('.sp-allocation').first().waitFor();
        const appearance = page.locator('.nfoot .sp-appearance');
        assert.equal(await appearance.count(), 1);
        assert.equal(await page.locator('.top .sp-appearance').count(), 0);
        const before = await page.locator('html').getAttribute('data-appearance');
        await appearance.click();
        await page
            .locator(`html[data-appearance="${before === 'day' ? 'night' : 'day'}"]`)
            .waitFor();
        await appearance.press('Space');
        await page.locator(`html[data-appearance="${before}"]`).waitFor();
        for (const width of [2048, 1440, 1120, 900, 768, 650, 390, 320, 2048]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForTimeout(200);
            assert.deepEqual(
                await page.evaluate(measure),
                [0, 0, 0],
                `${engine.name()} at ${width}`,
            );
        }
        await page.evaluate(() => {
            document.documentElement.classList.add('window-native');
        });
        await page.locator('.rail-switch').click();
        for (const width of [2048, 1120]) {
            await page.setViewportSize({ width, height: 900 });
            await page.waitForTimeout(350);
            assert.deepEqual(await page.evaluate(measure), [0, 0, 0], `Collapsed at ${width}`);
        }
    } finally {
        await browser.close();
    }
}
