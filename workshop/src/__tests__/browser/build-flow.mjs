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
        const p = await b.newPage();
        const errors = [];
        p.setDefaultTimeout(3000);
        p.on('pageerror', (e) => errors.push(e.message));
        const go = async (name) => {
            await p.locator('.sp-nav').getByRole('button', { name, exact: true }).click();
        };
        const tab = async (name) => {
            await p.getByRole('tab', { name, exact: true }).first().click();
        };
        const btn = async (name) => {
            await p.getByRole('button', { name, exact: true }).first().click();
        };
        await p.goto(`${process.argv[2]}?real&store#/overview`);
        await p.locator('.sp-pulse').waitFor();
        assert.deepEqual(await p.locator('[data-nav]').allTextContents(), [
            'Home',
            'Machines',
            'Machinefiles',
            'Extensions',
        ]);
        await go('Machines');
        await go('Extensions');
        await tab('Ports');
        await p.waitForURL(/extensions\/ports$/u);
        assert.equal(await p.locator('[data-nav=extensions]').getAttribute('aria-current'), 'page');
        await go('Machines');
        await p.locator('.sp-ramline').first().waitFor();
        await go('Machinefiles');
        const input = p.locator('input[type=file][aria-label="Import Machinefile"]');
        await input.setInputFiles({
            name: 'broken.yaml',
            mimeType: 'application/yaml',
            buffer: Buffer.from('kind: ['),
        });
        await p.locator('.build-shelf [role=alert]').waitFor();
        await btn('New Machinefile');
        await p.getByLabel('Draft name').fill('demo-server');
        await go('Machinefiles');
        await btn('Resume draft');
        assert.equal(await p.getByLabel('Draft name').inputValue(), 'demo-server');
        await btn('Reset');
        const confirm = p.getByRole('dialog', { name: 'Replace the current draft?' });
        await confirm.waitFor();
        await p.keyboard.press('Escape');
        await confirm.waitFor({ state: 'hidden' });
        assert.equal(await p.getByLabel('Draft name').inputValue(), 'demo-server');
        await btn('Save draft');
        await btn('Save draft');
        const overwrite = p.getByRole('dialog', { name: 'Replace demo-server?' });
        await overwrite.waitFor();
        await overwrite.getByRole('button', { name: 'Replace' }).click();
        await overwrite.waitFor({ state: 'hidden' });
        await go('Machinefiles');
        await p.reload();
        await btn('Open demo-server');
        assert.equal(await p.getByLabel('Draft name').inputValue(), 'demo-server');
        await go('Machinefiles');
        await tab('Templates');
        await p.locator('.pcard').first().waitFor();
        await tab('OS Images');
        await btn('Use this image');
        await p.waitForURL(/compose$/u);
        assert.equal(await p.locator('select[aria-label=Image]').inputValue(), '@spwn/macos-xcode');
        await p.goto(`${process.argv[2]}?real&store#/build`);
        await p.reload();
        await input.setInputFiles({
            name: 'ci.yaml',
            mimeType: 'application/yaml',
            buffer: Buffer.from(
                "kind: machinefile\nimage: '@spwn/ubuntu-24.04'\nsize: {cpus: 2, memory: 4G, disk: 32G}",
            ),
        });
        assert.equal(await p.getByLabel('Draft name').inputValue(), 'ci');
        assert.deepEqual(errors, []);
        report(engine, 'workspace, extensions, drafts, templates and images passed');
    } finally {
        await b.close();
    }
}
