import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { file, pressing, preview } from './__setup__/pressing.ts';

const store = join(import.meta.dir, '../../../../store/plugins');

afterEach(settled);

describe('mac', () => {
    afterEach(released);

    // invariant: what a Linux lacks and every Mac ships is no reason to refuse a Mac that does not exist yet: nothing
    // installs it there, so a preview that did not see it refused every file that named Node.
    test.each([
        { names: ['homebrew', 'node'], installs: 'node' },
        { names: ['mise', 'node'], installs: 'node' },
        { names: ['homebrew', 'fonts', 'node'], installs: 'node' },
    ])('a file of $names is previewed for a Mac', async ({ installs, names }) => {
        // Given - the plugins as the store ships them
        const { on, shelf } = await pressing();
        for (const name of ['homebrew', 'mise', 'node', 'node-libraries', 'fonts']) {
            shelf.plugin.set(`@spwn/${name}`, readFileSync(join(store, `${name}.yaml`), 'utf8'));
        }
        const plugins = names.map((name) => `'@spwn/${name}'`).join(', ');
        lay(join(on.project, file), `image: '@studio/ubuntu-24.04'\nplugins: [${plugins}]\n`);

        // When - it is previewed for a Mac
        const { steps } = await preview(on, file, ['macos']);

        // Then - Node comes last, and no library is installed for it
        expect(steps.at(-1)?.does).toContain(`install ${installs} `);
        expect(steps.filter(({ does }) => /libatomic|fonts/u.test(does))).toStrictEqual([]);
    });
});
