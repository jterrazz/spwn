import { document, root } from '../manifest.ts';

const whole =
    'kind: plugin\n' +
    "summary: 'An editor.'\n" +
    'app:\n' +
    '    installs: [cask]\n' +
    '    methods:\n' +
    '        - os: macos\n' +
    '          cask: editor\n' +
    'settings:\n' +
    '    - name: editor-theme\n' +
    "      summary: 'Its theme.'\n" +
    'skills:\n' +
    '    - name: editor\n' +
    "      summary: 'Use the editor.'\n";

const served =
    'kind: plugin\n' +
    "summary: 'The notes of a team.'\n" +
    'provides: [notes]\n' +
    'service:\n' +
    '    entry: [node, index.js]\n' +
    '    cookies:\n' +
    '        domains: [notes.example]\n' +
    '        names: [session]\n';

function swapped(given: string, old: string, replacement: string): string {
    if (!given.includes(old)) {
        throw new Error(`the document does not hold ${old}`);
    }
    return given.replace(old, () => replacement);
}

describe('manifest', () => {
    // invariant: a manifest is shelved only when it is read whole, and each refusal says where and what, in these words:
    // the twenty cases the manifest had before it was described keep their sentences word for word, but the number it
    // no longer carries.
    test('testAManifestIsShelvedOnlyWhenItIsReadWhole', () => {
        // Given - the documents a manifest is read from, whole or refused, each with the sentences it is read with
        const cases: readonly (readonly [string, string, readonly string[]])[] = [
            ['a whole manifest', whole, []],
            [
                'settings alone',
                "kind: plugin\nsummary: 'An editor.'\nsettings:\n    - name: editor-theme\n      summary: 'Its theme.'\n",
                [],
            ],
            [
                'a number, which a manifest no longer carries',
                `manifest: 2\n${whole}`,
                [
                    '1:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line',
                ],
            ],
            [
                'another kind',
                swapped(whole, 'kind: plugin', 'kind: kit'),
                ['1:1: its kind is not `plugin`'],
            ],
            [
                'no kind',
                swapped(whole, 'kind: plugin\n', ''),
                ['1:1: it has no `kind`: a plugin opens with `kind: plugin`'],
            ],
            [
                'a name, which its file says',
                swapped(whole, 'kind: plugin\n', 'kind: plugin\nname: editor\n'),
                [
                    '2:1: `name` is no key of a plugin now: a plugin is named by its file, `<name>.yaml`, so remove the line',
                ],
            ],
            ['a plugin it requires, by its Library name', `${whole}requires: ['@spwn/git', bun]\n`, []],
            [
                'a plugin it requires, by no Library name',
                `${whole}requires: [Git]\n`,
                ['14:12: `requires[0]` is not a Library name, bare or `@<source>/<name>`'],
            ],
            [
                'no summary',
                swapped(whole, "'An editor.'", "''"),
                ['2:10: it has no summary'],
            ],
            [
                'nothing held',
                "kind: plugin\nsummary: 'An editor.'\n",
                [
                    '1:1: it holds nothing: a plugin is an app, settings, skills, a service, or a mix of them',
                ],
            ],
            ['a service alone', served, []],
            [
                'a service that needs no cookie',
                swapped(
                    served,
                    '    cookies:\n        domains: [notes.example]\n        names: [session]\n',
                    '',
                ),
                [],
            ],
            [
                'a service with no entry',
                swapped(served, '[node, index.js]', '[]'),
                ['5:12: its service has no entry: the command the host starts it with'],
            ],
            [
                'a service shown as no command',
                swapped(served, 'provides: [notes]\n', ''),
                [
                    '3:1: its service is shown as no command: it provides the command a machine has for it',
                ],
            ],
            [
                'cookies of no domain',
                swapped(served, '[notes.example]', '[]'),
                ['7:18: the cookies of its service name no domain'],
            ],
            [
                'an app with no method',
                swapped(
                    whole,
                    '    methods:\n        - os: macos\n          cask: editor\n',
                    '    methods: []\n',
                ),
                ['5:14: its app has no method'],
            ],
            [
                'an app that installs an unknown way',
                swapped(whole, '[cask]', '[snap]'),
                [
                    '4:16: its app installs "snap", which is no way of a method: [apt cask bun script path]',
                ],
            ],
            [
                'a method for no system',
                swapped(whole, '        - os: macos\n          cask: editor\n', '        - cask: editor\n'),
                ['6:11: the method 1 of its app names one system, by `os` or by `family`'],
            ],
            [
                'a method for two systems',
                swapped(whole, '          cask: editor\n', '          cask: editor\n          family: linux\n'),
                ['8:11: the method 1 of its app names one system, by `os` or by `family`'],
            ],
            [
                'a method with no way',
                swapped(whole, '          cask: editor\n', ''),
                [
                    '6:11: the method 1 of its app has the ways [], and a method has exactly one of [apt cask bun script path]',
                ],
            ],
            [
                'a method with two ways',
                swapped(whole, '          cask: editor\n', '          cask: editor\n          bun: editor\n'),
                [
                    '8:11: the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask bun script path]',
                ],
            ],
            [
                'a setting with no name',
                swapped(whole, 'name: editor-theme', "name: ''"),
                ['9:13: its setting "" is not named in lowercase letters, digits and dashes'],
            ],
            [
                'a skill with no name',
                swapped(whole, '    - name: editor\n', "    - name: ''\n"),
                ['12:13: its skill "" is not named in lowercase letters, digits and dashes'],
            ],
            [
                'a permission that is none',
                `${whole}permissions: [screen-recordin]\n`,
                [
                    '14:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`; the nearest is `screen-recording`',
                ],
            ],
            [
                'three things wrong at once',
                `${swapped(swapped(whole, "summary: 'An editor.'", "sumary: 'An editor.'"), '[cask]', 'cask')}permissions: accessibility\n`,
                [
                    '1:1: it has no summary',
                    '2:1: `sumary` is no key of a plugin; the nearest is `summary`',
                    '4:15: `app.installs` is text, where a list is expected',
                    '14:14: `permissions` is text, where a list is expected',
                ],
            ],
        ];

        // When - each is read
        const said = cases.map(([does, given]) => [
            does,
            document.parse('editor.yaml', given)[2].sentences(),
        ]);

        // Then - each is shelved with no refusal, or refused in the sentences it owes
        expect(said).toStrictEqual(cases.map(([does, , says]) => [does, says]));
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

        // When - it is read
        const [, , refusals] = document.parse('zed.yaml', given);

        // Then - each refusal says its file, its place and what it is, and the page of every key ends them
        expect(refusals.error()).toBe(
            'zed.yaml:1:1: it has no summary\n' +
                'zed.yaml:1:1: `format` is no key of a plugin\n' +
                "zed.yaml:3:1: `sumary` is no key of a plugin; the nearest is `summary`\n" +
                'zed.yaml:5:5: `app.format` is no key of an app\n' +
                'zed.yaml:8:11: the method 1 of its app has the ways [], and a method has exactly one of [apt cask bun script path]\n' +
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
        const [read, , refusals] = document.parse(
            'editor.yaml',
            `${whole}permissions: [accessibility, screen-recording]\n`,
        );
        const [, , refused] = document.parse(
            'zed.yaml',
            swapped(whole, "summary: 'An editor.'\n", "sumary: 'An editor.'\n"),
        );

        // Then - the permissions are read in the order written, with the app and the default of internal
        expect(refusals.length).toBe(0);
        expect([read?.permissions, read?.app?.methods[0]?.cask, read?.internal]).toStrictEqual([
            ['accessibility', 'screen-recording'],
            'editor',
            false,
        ]);

        // Then - a refusal names its file, and ends on the page of the manifest
        expect(refused.error().endsWith('\nevery key it reads: docs/reference/plugin-manifest.md')).toBe(true);
        expect(
            refused
                .error()
                .startsWith(
                    "zed.yaml:1:1: it has no summary\nzed.yaml:2:1: `sumary` is no key of a plugin; the nearest is `summary`\n",
                ),
        ).toBe(true);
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
        const [read, , refusals] = document.parse('entry.yaml', given);
        const app = read?.app;
        const [first, second] = app?.methods ?? [];
        if (app === undefined || first === undefined || second === undefined) {
            throw new Error(`the manifest is not read: ${refusals.error()}`);
        }

        // Then - the method that says it runs as root, and the other does not
        expect([root(app, first), root(app, second)]).toStrictEqual([true, false]);

        // Given - the same app, which needs sudo itself
        const [everywhere] = document.parse(
            'entry.yaml',
            swapped(given, '    installs: [cask, apt]\n', '    installs: [cask, apt]\n    needs: [sudo]\n'),
        );
        const needing = everywhere?.app;

        // Then - it installs as root by every method
        expect(needing === undefined ? false : root(needing, second)).toBe(true);
    });
});
