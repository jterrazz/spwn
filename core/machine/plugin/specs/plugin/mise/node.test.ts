import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { planned } from '../../../contract/documents.ts';
import { following, inWorld, planOf } from '../__setup__/store.ts';

// value: what a plan of the store's Node by mise does on a fresh machine that holds mise.
async function steps(os: 'linux' | 'macos') {
    const file = following({ plugins: '[{"name":"@spwn/node","via":"mise"}]' });
    const dev = inWorld(os, undefined, undefined, file);
    dev.held.add('mise');
    const [exit, answer] = await planOf(dev, '@spwn/node');
    return { does: strict(answer, planned).steps.map((step) => step.does), exit };
}

describe('node', () => {
    afterEach(settled);

    // invariant: Node 26 starts only where the system has libatomic, which Ubuntu 24.04 does not ship and mise does not
    // bring: `node: error while loading shared libraries: libatomic.so.1` (mise 2026.12.15, Node 26.15.1).
    test('on Ubuntu the library Node needs is installed before Node, and a Mac is asked for none', async () => {
        // Given - a fresh Ubuntu and a fresh Mac, whose file installs Node by mise

        // When - each is planned
        const [ubuntu, mac] = [await steps('linux'), await steps('macos')];

        // Then - the library comes first on Ubuntu, and the Mac installs Node alone
        const library = ubuntu.does.findIndex((step) => step.includes('libatomic1'));
        const node = ubuntu.does.findIndex((step) => step.includes('with mise'));
        expect([ubuntu.exit, mac.exit]).toStrictEqual([0, 0]);
        expect([library >= 0, library < node]).toStrictEqual([true, true]);
        expect(mac.does.filter((step) => step.includes('libatomic'))).toStrictEqual([]);
        expect(mac.does.some((step) => step.includes('with mise'))).toBe(true);
    });
});
