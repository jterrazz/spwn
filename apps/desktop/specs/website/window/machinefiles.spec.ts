import { Buffer } from 'node:buffer';
import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, shown, windowOn } from './__setup__/drawn.ts';

const sample = `# Browser team
kind: machinefile
extends: '@lab/base'
plugins:
  - {name: '@spwn/node', via: mise} # managed here
`;

afterAll(closed);

describe.each(['cr', 'wk'] as const)('machinefiles — editing a copy in %s', (engine) => {
    async function imported() {
        const page = await windowOn(website, engine, {
            query: 'real&store',
            route: 'build',
            width: 1190,
        });
        await page.getByLabel('Import Machinefile').setInputFiles({
            name: 'browser.yaml',
            mimeType: 'text/yaml',
            buffer: Buffer.from(sample),
        });
        await shown(page, '[aria-label="Install @spwn/node with"]');
        return page;
    }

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
