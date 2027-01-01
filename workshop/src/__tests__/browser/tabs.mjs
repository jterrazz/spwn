import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

function report(...words) {
    process.stdout.write(
        `${words.map((word) => (typeof word === 'string' ? word : JSON.stringify(word))).join(' ')}\n`,
    );
}

for (const name of ['webkit', 'chromium']) {
    const b = await { chromium, webkit }[name].launch();
    const p = await b.newPage({
        colorScheme: 'dark',
        viewport: { width: 1456, height: 900 },
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(2800);
    const base = process.argv[2] || 'http://127.0.0.1:43768/';
    const resize = async (width) => {
        await p.setViewportSize({ width, height: 820 });
        await p.waitForTimeout(140);
    };
    await p.goto(`${base}?real&store#/machine/This%20Mac/overview`);
    const local = p.locator('.sp-local');
    const ports = local.locator('[data-tab=network]');
    const tip = p.locator('.sp-tab-tip');
    await ports.waitFor();
    await p.waitForTimeout(450);
    assert.equal(await local.getAttribute('data-density'), 'full');
    assert.equal(await p.locator('.uline,.st-menu').count(), 0);
    assert.equal(await p.locator('.top .st-trail').count(), 1);
    assert.equal(await local.locator('button').count(), 10);
    await resize(1024);
    assert.equal(await ports.locator('.tl').isVisible(), false);
    const box = await ports.boundingBox();
    await ports.hover();
    await tip.waitFor();
    assert.equal(await tip.textContent(), 'Ports');
    assert.deepEqual(await ports.boundingBox(), box);
    await ports.click();
    await p.waitForURL(/network$/u);
    await ports.press('ArrowRight');
    await p.waitForURL(/servers$/u);
    await resize(390);
    assert.ok((await local.evaluate((r) => r.scrollWidth - r.clientWidth)) <= 1);
    await resize(1376);
    await p.getByRole('button', { name: 'Machinefiles', exact: true }).first().click();
    await local.locator('[data-tab=images]').click();
    await p.waitForURL(/library\/images$/u);
    assert.equal(await local.getAttribute('data-density'), 'full');
    assert.equal(await local.locator('[aria-selected=true]').textContent(), 'OS Images');
    await p.locator('.sp-system-card').first().waitFor();
    assert.equal(await p.locator('.sp-system-card').count(), 3);
    await p.getByText('Use this image', { exact: true }).first().click();
    await p.waitForURL(/compose$/u);
    assert.equal(await p.locator('select[aria-label=Image]').inputValue(), '@spwn/macos-xcode');
    assert.deepEqual(errors, []);
    await b.close();
    report(name, 'adaptive tabs passed');
}
