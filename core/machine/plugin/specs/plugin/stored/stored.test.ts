import { settled } from '@spwn/test/double';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../plugin/manifest.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import { compose } from '../../../composition.ts';
import { systemOf } from '../../../internal/application/reading.ts';
import { brings, choose, way } from '../../../internal/domain/method.ts';
import { Shelf } from '../__setup__/bench.ts';

const store = join(import.meta.dir, '../../../../../../store/plugins');

// value: a plugin of the store, read from its file as the Library reads it.
function stored(name: string): Manifest {
    const [manifest, , refusals] = document.parse(
        `${name}.yaml`,
        readFileSync(join(store, `${name}.yaml`)),
    );
    if (manifest === undefined || refusals.list.length > 0) {
        throw new Error(refusals.error());
    }
    return manifest;
}

describe('stored', () => {
    afterEach(settled);

    test("the store's rtk installs by its formula on a Mac, and brings the store's Homebrew where the Mac has none", () => {
        // Given - the store's rtk and Homebrew, as the Library reads them
        const library = new Map([['@spwn/homebrew', stored('homebrew')]]);
        const rtk = stored('rtk');
        if (rtk.app === undefined) {
            throw new Error('rtk has no app');
        }

        // When - its method is chosen on a Mac, and asked what it brings with Homebrew and without it
        const method = choose('@spwn/rtk', rtk.app, { families: [], os: 'macos', ways: [] });
        const bare = brings(method, { families: [], os: 'macos', ways: [] }, library);
        const brewed = brings(
            method,
            { families: [], os: 'macos', ways: ['cask', 'formula'] },
            library,
        );

        // Then - the formula rtk, brought by Homebrew only where it is missing
        expect([way(method), method.formula, bare, brewed]).toStrictEqual([
            'formula',
            'rtk',
            ['@spwn/homebrew'],
            [],
        ]);
    });

    test('a Mac whose Homebrew answers has its two ways, casks and formulae, and one whose Homebrew does not has none', async () => {
        // Given - a Mac whose brew answers, and one whose brew is missing
        const part = compose({ shelf: new Shelf() });
        const brewed = newMachine('mac', part)
            .answer('Darwin\n', 0, 'uname', '-s')
            .answer('', 0, 'brew', 'list', '--cask');
        const bare = newMachine('mac', part).answer('Darwin\n', 0, 'uname', '-s');

        // When - each is read for the plan
        const systems = [await systemOf(background(), brewed), await systemOf(background(), bare)];

        // Then - the Mac with Homebrew has both ways, the other none
        expect(systems.map((one) => one.ways)).toStrictEqual([['cask', 'formula'], []]);
    });
});
