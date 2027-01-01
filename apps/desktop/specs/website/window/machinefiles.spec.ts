import { Buffer } from 'node:buffer';
import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, shown, textIn, windowOn } from './__setup__/drawn.ts';

const sample = `# Browser team
kind: machinefile
extends: '@lab/base'
plugins:
  - {name: '@spwn/node', via: mise} # managed here
`;

afterAll(closed);

describe.each(['cr', 'wk'] as const)('machinefiles — editing a copy in %s', (engine) => {
    async function shelf(width = 1190) {
        const page = await windowOn(website, engine, {
            query: 'real&store',
            route: 'build',
            width,
        });
        return page;
    }

    async function imported(source = sample, width = 1190) {
        const page = await shelf(width);
        await page.getByLabel('Import Machinefile').setInputFiles({
            name: 'browser.yaml',
            mimeType: 'text/yaml',
            buffer: Buffer.from(source),
        });
        await shown(page, '[aria-label="Install @spwn/node with"]');
        return page;
    }

    test('only individual files can be opened as window drafts', async () => {
        // Given - the Machinefiles page
        const page = await shelf();
        // When - the owner looks for ways to open a file
        await shown(page, '.build-shelf');
        // Then - folders belong to the engine and cannot be captured as a browser snapshot
        await expect(page.getByRole('button', { name: /Open folder/iu }).count()).resolves.toBe(0);
        await expect(page.locator('input[webkitdirectory]').count()).resolves.toBe(0);
        await expect(page.getByLabel('Import Machinefile').count()).resolves.toBe(1);
        await page.context().close();
    });

    test('copying YAML reports success only once the annotated edit reaches the clipboard', async () => {
        // Given - a local edit and a clipboard that has yet to confirm the write
        const page = await imported();
        await page.getByLabel('Install @spwn/node with').selectOption('apt');
        await page.evaluate(() => {
            let copied = '';
            Object.defineProperty(navigator, 'clipboard', {
                value: {
                    readText: async () => await Promise.resolve(copied),
                    writeText: async (text: string) => {
                        await new Promise<void>((resolve) => {
                            globalThis.addEventListener(
                                'accept-copy',
                                () => {
                                    copied = text;
                                    resolve();
                                },
                                { once: true },
                            );
                        });
                    },
                },
            });
        });
        // When - the owner asks for the edited YAML
        const copy = page.getByRole('button', { name: 'Copy YAML' });
        await expect(copy.count()).resolves.toBe(1);
        await copy.click();
        const status = page.locator('.st-card [role="status"]');
        const pending = await status.textContent();
        await page.evaluate(() => globalThis.dispatchEvent(new Event('accept-copy')));
        // Then - only the accepted write is acknowledged and it includes the comments
        await textIn(page, ['.st-card [role="status"]', /^YAML copied\.$/u]);
        expect(pending).toBe('Copying YAML…');
        await expect(page.evaluate(async () => await navigator.clipboard.readText())).resolves.toBe(
            sample.replace('via: mise', 'via: apt'),
        );
        await page.context().close();
    });

    test('a denied copy leaves the YAML available to copy by hand', async () => {
        // Given - the webview cannot write to its clipboard
        const page = await imported();
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', {
                value: { writeText: async () => await Promise.reject(new Error('Denied')) },
            });
        });
        // When - a write fails
        const copy = page.getByRole('button', { name: 'Copy YAML' });
        await expect(copy.count()).resolves.toBe(1);
        await copy.click();
        // Then - a recovery path replaces the status, with the original text still intact
        await textIn(page, [
            '.st-card [role="status"]',
            'Could not copy. Open YAML and copy the text manually.',
        ]);
        await page.getByRole('button', { name: 'YAML', exact: true }).click();
        await expect(page.getByLabel('YAML', { exact: true }).inputValue()).resolves.toBe(sample);
        await page.context().close();
    });

    test('editing one resource cannot fill the others or enable a partial estimate', async () => {
        // Given - a complete image and only a CPU default
        const page = await imported(`${sample}image: '@spwn/ubuntu-24.04'\nsize: {cpus: 4}\n`);
        // When - only memory is added
        const memory = page.getByLabel('RAM', { exact: true });
        await expect(memory.inputValue()).resolves.toBe('');
        await memory.fill('8192M');
        const preview = await page
            .getByRole('button', { name: 'Preview on a device' })
            .isDisabled();
        const summary = await page.locator('aside.st-card p').first().textContent();
        await page.getByRole('button', { name: 'YAML', exact: true }).click();
        const yaml = await page.getByLabel('YAML', { exact: true }).inputValue();
        await page.context().close();
        // Then - disk remains absent, including in the human-readable summary
        expect(preview).toBe(true);
        expect(summary).toBe('4 cores · 8192M RAM');
        expect(yaml).toContain('8192M');
        expect(yaml).not.toContain('disk:');
    });

    test('a narrow editor keeps the size action next to its fields and saves only the remaining values', async () => {
        // Given - a complete set of defaults in a 900-pixel-wide desktop window
        const page = await imported(`${sample}size: {cpus: 4, memory: 8192M, disk: 1T}\n`, 900);
        const clear = page.getByRole('button', { name: 'Remove explicit size' });
        const disk = page.getByLabel('Disk', { exact: true });
        const field = await disk.boundingBox();
        const action = await clear.boundingBox();
        // When - the owner clears just the disk and reopens the shelf
        await disk.fill('');
        await page.getByRole('button', { name: 'Save draft' }).click();
        await textIn(page, ['.st-card [role="status"]', 'Saved for this window.']);
        await page.getByRole('button', { name: 'My Machinefiles' }).click();
        const card = page.getByRole('button', { name: 'Open browser', exact: true });
        // Then - the control shares the row and the saved summary reflects only two values
        expect(
            field &&
                action &&
                action.y < field.y + field.height &&
                action.y + action.height > field.y,
        ).toBe(true);
        await expect(card.locator('span:not([aria-hidden])').textContent()).resolves.toBe(
            'No explicit image · 4 cores · 8192M RAM',
        );
        await page.context().close();
    });

    test('device estimates convert mixed units before counting copies', async () => {
        // Given - 8192M of memory and a 1T disk in the same file
        const size = '{cpus: 4, memory: 8192M, disk: 1T}';
        const page = await imported(`${sample}image: '@spwn/ubuntu-24.04'\nsize: ${size}\n`);
        await expect(page.getByLabel('RAM', { exact: true }).inputValue()).resolves.toBe('8192M');
        await expect(page.getByLabel('Disk', { exact: true }).inputValue()).resolves.toBe('1T');
        // When - the owner asks for two copies on one device
        await page.getByRole('button', { name: 'Preview on a device' }).click();
        await page.getByLabel('Copies', { exact: true }).selectOption('2');
        // Then - both the memory and the disk are expressed in the same unit as the device
        await expect(page.getByRole('dialog').locator('h3').first().textContent()).resolves.toBe(
            '16 GB RAM · 2048 GB disk',
        );
        await page.context().close();
    });

    test('a change of manager keeps annotations and leaves inherited hardware to the parent', async () => {
        // Given - a child with its own plugin and no hardware fields
        const page = await imported();
        const preview = await page
            .getByRole('button', { name: 'Preview on a device' })
            .isDisabled();
        // When - the owner chooses a different installation method
        await page.getByLabel('Install @spwn/node with').selectOption('apt');
        await page.getByRole('button', { name: 'YAML', exact: true }).click();
        const yaml = await page.getByLabel('YAML', { exact: true }).inputValue();
        await page.context().close();
        // Then - the document remains partial and the preview cannot invent a capacity estimate
        expect(preview).toBe(true);
        expect(yaml).toContain('via: apt');
        expect(yaml).toContain('# managed here');
        expect(yaml).not.toMatch(/^(?:image|size):/mu);
    });

    test('the last removal keeps an explicit empty list until the owner restores inheritance', async () => {
        // Given - a child that overrides its parent's plugins
        const page = await imported();
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        // When - the owner first removes every plugin and then opts back into inheritance
        await button('Remove @spwn/node').click();
        await button('YAML').click();
        const empty = await page.getByLabel('YAML', { exact: true }).inputValue();
        await button('Design').click();
        await button('Use inherited plugins').click();
        await button('YAML').click();
        const inherited = await page.getByLabel('YAML', { exact: true }).inputValue();
        await page.context().close();
        // Then - the two choices have different meanings
        expect(empty).toContain('plugins: []');
        expect(inherited).not.toContain('plugins:');
        expect(inherited).toContain('@lab/base');
    });
});
