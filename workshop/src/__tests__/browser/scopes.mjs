import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

function report(...words) {
    process.stdout.write(
        `${words.map((word) => (typeof word === 'string' ? word : JSON.stringify(word))).join(' ')}\n`,
    );
}

for (const engine of ['webkit', 'chromium']) {
    const b = await { chromium, webkit }[engine].launch();
    try {
        const p = await b.newPage({ viewport: { width: 1376, height: 880 } });
        const errors = [];
        p.setDefaultTimeout(2800);
        p.on('pageerror', (e) => errors.push(e.message));
        await p.goto(`${process.argv[2]}?real&store#/overview`);
        await p.locator('.sp-pulse').waitFor();
        const groups = p.locator('.host-group');
        assert.equal(await groups.count(), 2);
        assert.equal(await groups.first().locator('.child').count(), 3);
        const trigger = (name) =>
            p.getByRole('button', { name: `Sections for ${name}`, exact: true });
        const menu = p.locator('.scope-menu:popover-open');
        await trigger('Mac Mini').focus();
        await p.keyboard.press('Enter');
        await menu.getByText('Guests', { exact: true }).click();
        await p.waitForURL(/machines$/u);
        assert.equal(await p.locator('.sp-local [aria-selected=true]').textContent(), 'Guests');
        await p.locator('.guest-capacity .sp-ramline').waitFor();
        assert.match(await p.locator('.guest-capacity').textContent(), /24 GB of 64 GB/u);
        await trigger('dev').focus();
        await p.keyboard.press('Enter');
        assert.equal(await menu.getByText('Guests', { exact: true }).count(), 0);
        assert.equal(await menu.getByText('Automations', { exact: true }).count(), 0);
        await menu.getByText('Machinefile', { exact: true }).click();
        await p.waitForURL(/dev\/machinefile$/u);
        await trigger('ios-build').focus();
        await p.keyboard.press('Enter');
        await menu.getByText('Ports', { exact: true }).click();
        await p.waitForURL(/ios-build\/network$/u);
        await trigger('dev').focus();
        await p.keyboard.press('Enter');
        await p.keyboard.press('Escape');
        assert.equal(await menu.count(), 0);
        await p.setViewportSize({ width: 390, height: 840 });
        await p.getByRole('button', { name: 'Open the menu' }).click();
        await trigger('dev').click();
        await menu.getByText('Overview', { exact: true }).click();
        await p.waitForURL(/dev\/overview$/u);
        await p.locator('.nav[inert]').waitFor({ state: 'attached' });
        assert.deepEqual(errors, []);
        report(engine, 'host groups and scoped navigation passed');
    } finally {
        await b.close();
    }
}
