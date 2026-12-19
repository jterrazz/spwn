import { resolve } from 'node:path';

import { addedOf, addedPlugins, pluginsOf, storeOut } from '../../__setup__/store.ts';

const root = resolve(import.meta.dir, '../../..');

const list = '{"call":"library.list","input":{}}';
const listed =
    '{"answer":{"sources":[{"source":"yours","kinds":[]},{"source":"spwn","kinds":[{"kind":"image","files":[{"name":"@spwn/macos","summary":"macOS."}]},{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git \\u003cscm\\u003e."},{"name":"@spwn/late","summary":"Added after."}]},{"kind":"pack","files":[{"name":"@spwn/late","summary":"A pack."}]}]}]}}\n';

describe('store', () => {
    test('a plugin added to the store after the freeze leaves both engines answers of library.list and library.show', () => {
        // Given - a list that names a plugin added after the freeze beside one the oracle was frozen with, a show of the added plugin by both of its names, a show of a frozen one, and a call of another brick
        const added = new Set(['late']);
        const shown = (name: string): string =>
            storeOut(
                `{"call":"library.show","input":{"name":"${name}"}}`,
                '{"answer":{"name":"x"}}\n',
                added,
            );

        // Then - the added plugin leaves the plugins of the list alone, the rest written as Go writes it; both shows of it read as one answer whoever tells it; every other answer is as told
        expect([
            storeOut(list, listed, added),
            shown('@spwn/late'),
            shown('late'),
            shown('@spwn/git'),
            storeOut(list, listed, new Set()),
            storeOut('{"call":"machines.list","input":{}}', listed, added),
            storeOut(list, 'not a line of JSON\n', added),
        ]).toStrictEqual([
            '{"answer":{"sources":[{"source":"yours","kinds":[]},{"source":"spwn","kinds":[{"kind":"image","files":[{"name":"@spwn/macos","summary":"macOS."}]},{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git \\u003cscm\\u003e."}]},{"kind":"pack","files":[{"name":"@spwn/late","summary":"A pack."}]}]}]}}\n',
            '{"answer":"a plugin of the store added after the oracle was frozen"}\n',
            '{"answer":"a plugin of the store added after the oracle was frozen"}\n',
            '{"answer":{"name":"x"}}\n',
            listed,
            listed,
            'not a line of JSON\n',
        ]);
    });

    test('the plugins added after the freeze are those of the root store that the frozen commit store does not hold', () => {
        // Given - the frozen store and the root store, each a listing of paths
        const frozen = [
            'store/plugins/README.md',
            'store/plugins/git.yaml',
            'store/plugins/git-identity.yaml',
            'store/plugins/git-identity/effect.go',
        ];
        const now = [
            'store/plugins/git.yaml',
            'store/plugins/git-identity.yaml',
            'store/plugins/git-identity/effect.ts',
            'store/plugins/rtk.yaml',
            'store/plugins/rtk/README.md',
        ];

        // Then - a plugin is a manifest at the top of the store, and the added ones are the root's alone
        expect([[...pluginsOf(frozen)], [...addedOf(now, frozen)]]).toStrictEqual([
            ['git', 'git-identity'],
            ['rtk'],
        ]);
    });

    test('the plugins added after the freeze are read from git at the frozen commit, and the frozen store is no plugin of them', () => {
        // Given - the plugins of the root's store added after the freeze, read from git at the frozen commit
        const added = addedPlugins(root);

        // Then - the store gained plugins since, and homebrew, of the frozen store, is none of them
        expect([added.size > 0, added.has('homebrew')]).toStrictEqual([true, false]);
    });
});
