import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { file, pressing, preview } from './__setup__/pressing.ts';

afterEach(settled);

// value: a secret of no shape the screen knows.
const planted = ['orchid', 'lantern', 'velvet'].join('-');

const served = (query: string): string =>
    `kind: plugin\nsummary: 'Its maker serves it.'\napp:\n    install:\n        script:\n            - url: https://tools.example/install.sh?k=${query}\n              installed-if: { path: /opt/asked }\n`;

describe('address', () => {
    afterEach(released);

    // invariant: what a preview hides of an address is still in its digest.
    test('a preview hides what an address may carry, and one where that alone changed is another', async () => {
        // Given - a file whose script is at an address with a secret
        const { on, shelf } = await pressing();
        shelf.plugin.set('asked', served(planted));
        lay(join(on.project, file), "image: '@studio/ubuntu-24.04'\nplugins: [asked]\n");

        // When - it is previewed, then once more as the secret alone changed
        const first = await preview(on);
        shelf.plugin.set('asked', served('another'));
        const second = await preview(on);

        // Then - every place that names the address shows it so, and the two digests differ
        const [said = '', then = ''] = [first, second].map((one) => JSON.stringify(one));
        expect(said.split('https://tools.example/install.sh?withheld').length).toBeGreaterThan(3);
        expect([said, then].some((one) => one.includes('?k=') || one.includes(planted))).toBe(
            false,
        );
        expect(second.digest).not.toBe(first.digest);
    });
});
