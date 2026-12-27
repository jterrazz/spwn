import type { Shape } from '../../kernel/schema/schema.ts';
import { document } from '../manifest.ts';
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
    test('an installer can name a single file by trigger inside the plugin', () => {
        // Given - the same script with different sources
        const file = 'tool.yaml';
        const read = (source: string) =>
            document.parse(
                file,
                `kind: plugin
summary: Tool
app:
    install:
        script:
            - installed-if: { command: tool }
              ${source}
`,
            );

        // Then - only the install trigger is allowed and it cannot also name another source
        expect(read('from: scripts/install.sh')[2].sentences()).toStrictEqual([]);
        const invalid = [
            'from: ../scripts/install.sh',
            'from: /scripts/install.sh',
            'from: scripts/uninstall.sh',
            'from: scripts/install.sh\n              run: other',
            'from: scripts/install.sh\n              url: https://example.org',
        ];
        expect(invalid.filter((source) => read(source)[2].length === 0)).toStrictEqual([]);
    });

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
    // `format:` line is no key anywhere.
    test('testARefusalSaysItsFileItsPlaceAndTheNearestName', () => {
        // Given - a manifest that is wrong at the root, in its app, in its `install:` and in its permissions
        const given =
            'format: 2\n' +
            'kind: plugin\n' +
            "sumary: 'An editor.'\n" +
            'app:\n' +
            '    format: 2\n' +
            '    install:\n' +
            '        cak: editor\n' +
            'permissions: [screen-recordin]\n';

        const refusals = document.parse('zed.yaml', given)[2];

        // Then - each refusal says its file, its place and what it is, and the page of every key ends them
        expect(refusals.error()).toBe(
            'zed.yaml:1:1: it has no summary\n' +
                'zed.yaml:1:1: `format` is no key of a plugin\n' +
                'zed.yaml:3:1: `sumary` is no key of a plugin; the nearest is `summary`\n' +
                'zed.yaml:5:5: `app.format` is no key of an app\n' +
                'zed.yaml:7:9: `app.install.cak` is no key of a way; the nearest is `cask`\n' +
                'zed.yaml:8:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`, `remote-desktop`; the nearest is `screen-recording`\n' +
                'every key it reads: docs/reference/plugin-manifest.md',
        );
        expect(refusals.list.map((refusal) => refusal.nearest)).toStrictEqual([
            '',
            '',
            'summary',
            '',
            'cask',
            'screen-recording',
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
            read[0]?.app?.install?.cask,
            read[0]?.internal,
        ]).toStrictEqual([['accessibility', 'screen-recording'], 'editor', false]);

        // Then - a refusal names its file, and ends on the page of the manifest
        expect(refused.error().endsWith(ends)).toBe(true);
        expect(refused.error().split('\n').slice(0, 2)).toStrictEqual([
            'zed.yaml:1:1: it has no summary',
            'zed.yaml:2:1: `sumary` is no key of a plugin; the nearest is `summary`',
        ]);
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

    test('the manifest gives its description by the name the Go gives it', async () => {
        // Given - every value the file gives
        const given = await import('../manifest.ts');

        // Then - the Go's Document alone: the need of root is the plugin brick's, which knows each manager's
        expect(Object.keys(given).toSorted()).toStrictEqual(['document']);
    });
});
