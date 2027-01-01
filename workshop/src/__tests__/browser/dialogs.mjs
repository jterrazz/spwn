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
        p.on('pageerror', (e) => errors.push(e.message));
        p.setDefaultTimeout(2800);
        for (const [width, appearance] of [
            [1376, 'night'],
            [390, 'day'],
        ]) {
            await p.setViewportSize({ width, height: 840 });
            await p.goto(`${process.argv[2]}?real&store&appearance=${appearance}#/overview`);
            await p.locator('.sp-pulse').waitFor();
            const trigger = p
                .getByRole('button', { name: 'Search', exact: true })
                .filter({ visible: true });
            assert.equal(await trigger.count(), 1);
            assert.equal(await trigger.getAttribute('aria-haspopup'), 'dialog');
            assert.equal(await trigger.getAttribute('aria-keyshortcuts'), 'Meta+K Control+K');
            await trigger.click();
            const search = p.getByRole('combobox', { name: 'Find or do' });
            await search.waitFor();
            assert.ok(await search.evaluate((el) => el === document.activeElement));
            await search.fill('zzznoresult');
            await p.getByText('Nothing matches.').waitFor();
            await search.fill('');
            await search.press('ArrowDown');
            assert.equal(await search.getAttribute('aria-activedescendant'), 'pi1');
            await search.fill('machinefiles');
            await search.press('Enter');
            await p.waitForURL(/build$/u);
            await p.keyboard.press('Meta+k');
            await search.press('Escape');
            await p.goto(
                `${process.argv[2]}?real&store&appearance=${
                    appearance
                }#/machine/This%20Mac/overview`,
            );
            await p.getByRole('button', { name: 'Spawn here', exact: true }).first().click();
            const d = p.getByRole('dialog', { name: 'New machine' });
            await d.locator('.spawn-host').getByText('Mac Mini').waitFor();
            await d.locator('.lst button').filter({ hasText: 'Developer' }).click();
            await d.locator('.job-details summary').click();
            await d.locator('.job-fields input').first().waitFor();
            assert.deepEqual(
                await d.evaluate((x) =>
                    [...x.querySelectorAll('.lst,.det,.spw,.ft,.sheader')]
                        .filter((y) => y.scrollWidth > y.clientWidth + 1)
                        .map((y) => y.className),
                ),
                [],
            );
            await d.getByText('Cancel').click();
            await d.waitFor({ state: 'detached' });
            report(
                engine,
                width,
                appearance,
                'search, navigation, host, templates, details and cancel passed',
            );
        }
        assert.deepEqual(errors, []);
    } finally {
        await b.close();
    }
}
