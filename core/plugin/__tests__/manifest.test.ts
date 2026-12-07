import type { Shape } from '../../kernel/schema/schema.ts';
import { document, root } from '../manifest.ts';
import { cases, swapped, whole } from './__setup__/documents.ts';

const ends = '\nevery key it reads: docs/reference/plugin-manifest.md';

// value: every sentence a shape says, its own, those of its keys and words, and those of the shapes under it.
function described(shape: Shape): string[] {
    return [
        shape.says,
        ...shape.words.map((word) => word.says),
        ...shape.fields.flatMap((field) => [field.says, ...described(field.shape)]),
        ...(shape.of === null ? [] : described(shape.of)),
    ];
}

describe('manifest', () => {
    // invariant: a manifest is shelved only when it is read whole, and each refusal says where and what, in these words:
    // the twenty cases the manifest had before it was described keep their sentences word for word, but the number it
    // no longer carries.
    test('testAManifestIsShelvedOnlyWhenItIsReadWhole', () => {
        // Given - each document, whole or refused, read as a manifest
        const said = cases.map(([does, given]) => [
            does,
            document.parse('editor.yaml', given)[2].sentences(),
        ]);

        // Then - each is shelved with no refusal, or refused in the sentences it owes
        expect(said).toStrictEqual(cases.map(([does, , says]) => [does, [...says]]));
    });

    // invariant: a refusal names its file, its line, its column and the nearest key or word, below the root as at it; a
    // `format:` line is no key anywhere; and nothing under the retired `manifest` is read, whatever it holds.
    test('testARefusalSaysItsFileItsPlaceAndTheNearestName', () => {
        // Given - a manifest that is wrong at the root, in its app, in a method, in its permissions and in a retired key
        const given =
            'format: 2\n' +
            'kind: plugin\n' +
            "sumary: 'An editor.'\n" +
            'app:\n' +
            '    format: 2\n' +
            '    installs: [cask]\n' +
            '    methods:\n' +
            '        - os: macos\n' +
            '          cak: editor\n' +
            'permissions: [screen-recordin]\n' +
            'manifest: {format: 2, kind: [plugin]}\n';

        const refusals = document.parse('zed.yaml', given)[2];

        // Then - each refusal says its file, its place and what it is, and the page of every key ends them
        expect(refusals.error()).toBe(
            'zed.yaml:1:1: it has no summary\n' +
                'zed.yaml:1:1: `format` is no key of a plugin\n' +
                'zed.yaml:3:1: `sumary` is no key of a plugin; the nearest is `summary`\n' +
                'zed.yaml:5:5: `app.format` is no key of an app\n' +
                'zed.yaml:8:11: the method 1 of its app has the ways [], and a method has exactly one of [apt cask formula bun script path]\n' +
                'zed.yaml:9:11: `app.methods[0].cak` is no key of a method; the nearest is `cask`\n' +
                'zed.yaml:10:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`; the nearest is `screen-recording`\n' +
                'zed.yaml:11:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line\n' +
                'every key it reads: docs/reference/plugin-manifest.md',
        );
        expect(refusals.list.map((refusal) => refusal.nearest)).toStrictEqual([
            '',
            '',
            'summary',
            '',
            '',
            'cask',
            'screen-recording',
            '',
        ]);
    });

    // invariant: what is read is the manifest: the permissions a plugin needs granted, in the order it writes them.
    test('testAManifestSaysThePermissionsItNeeds', () => {
        // Given - a manifest that needs two permissions, and one whose summary is misspelled
        const read = document.parse(
            'editor.yaml',
            `${whole}permissions: [accessibility, screen-recording]\n`,
        );
        const refused = document.parse(
            'zed.yaml',
            swapped(whole, "summary: 'An editor.'\n", "sumary: 'An editor.'\n"),
        )[2];

        // Then - the permissions are read in the order written, with the app and the default of internal
        expect(read[2]).toHaveLength(0);
        expect([
            read[0]?.permissions,
            read[0]?.app?.methods[0]?.cask,
            read[0]?.internal,
        ]).toStrictEqual([['accessibility', 'screen-recording'], 'editor', false]);

        // Then - a refusal names its file, and ends on the page of the manifest
        expect(refused.error().endsWith(ends)).toBe(true);
        expect(refused.error().split('\n').slice(0, 2)).toStrictEqual([
            'zed.yaml:1:1: it has no summary',
            'zed.yaml:2:1: `sumary` is no key of a plugin; the nearest is `summary`',
        ]);
    });

    // invariant: a method's steps are admin steps when the app or that method says `needs: sudo`, and no other's are.
    test('testAMethodRunsAsRootWhereItsManifestNeedsSudo', () => {
        // Given - an app whose first method needs sudo and whose second does not
        const given = swapped(
            swapped(
                whole,
                '          cask: editor\n',
                '          cask: editor\n          needs: [sudo]\n        - os: any\n          apt: [editor]\n',
            ),
            '    installs: [cask]\n',
            '    installs: [cask, apt]\n',
        );
        const app = document.parse('entry.yaml', given)[0]?.app;
        const [first, second] = app?.methods ?? [];
        if (app === undefined || first === undefined || second === undefined) {
            throw new Error('the manifest is not read');
        }

        // Then - the method that says it runs as root, and the other does not
        expect([root(app, first), root(app, second)]).toStrictEqual([true, false]);

        // Given - the same app, which needs sudo itself
        const needing = document.parse(
            'entry.yaml',
            swapped(
                given,
                '    installs: [cask, apt]\n',
                '    installs: [cask, apt]\n    needs: [sudo]\n',
            ),
        )[0]?.app;

        // Then - it installs as root by every method
        expect(needing === undefined ? false : root(needing, second)).toBe(true);
    });

    // invariant: beta 1.0 is the Machine domain alone: no key of the manifest is described by an agent.
    test('a key of the manifest is described with no agent in it', () => {
        // Given - every sentence of the description: each key's, each object's, each word's
        const said = [
            ...document.properties().map((one) => one.says),
            ...described(document.describe()),
        ];

        // Then - none says the word, and the list is not empty
        expect(said.length).toBeGreaterThan(0);
        expect(said.filter((one) => /agent/iu.test(one))).toStrictEqual([]);
    });

    test('the manifest gives its description and the need of root by the names the Go gives them', async () => {
        // Given - every value the file gives
        const given = await import('../manifest.ts');

        // Then - the Go's Document, and the method of an app turned into a function that takes the app first
        expect(Object.keys(given).toSorted()).toStrictEqual(['document', 'root']);
    });
});
