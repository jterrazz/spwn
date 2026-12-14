import { sound } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const file = 'store/plugins/timezone.yaml';
const timezone = sound()[file] ?? '';

const refused = (at: string, said: string): readonly string[] => [
    `${file}:${at}: ${said}`,
    'every key it reads: docs/reference/plugin-manifest.md',
];

// value: the oracle's fixtures of S-08 (`s08_manifests_test.go`), under their names.
export const fixturesS08: readonly Fixture[] = [
    {
        rule: 'S-08',
        breaks: 'a manifest with a key the plugin API does not have',
        patch: { [file]: `${timezone}colour: blue\n` },
        says: refused('7:1', '`colour` is no key of a plugin'),
    },
    {
        rule: 'S-08',
        breaks: 'a manifest with a key written a letter off',
        patch: { [file]: `${timezone}sumary: 'The clock.'\n` },
        says: refused('7:1', '`sumary` is no key of a plugin; the nearest is `summary`'),
    },
    {
        rule: 'S-08',
        breaks: 'a manifest that still carries a number',
        patch: { [file]: `manifest: 2\n${timezone}` },
        says: refused(
            '1:1',
            '`manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line',
        ),
    },
    {
        rule: 'S-08',
        breaks: 'a manifest that says no kind',
        patch: { [file]: timezone.replace('kind: plugin\n', '') },
        says: refused('1:1', 'it has no `kind`: a plugin opens with `kind: plugin`'),
    },
    {
        rule: 'S-08',
        breaks: 'a script of an app for two systems',
        patch: {
            [file]: `${timezone}app:\n    install:\n        script:\n            - {os: macos, family: linux, run: make, installed-if: { path: /a }}\n`,
        },
        says: refused(
            '10:16',
            'it names its system twice: by `os` or by `family`, or by neither for every system',
        ),
    },
    {
        rule: 'S-08',
        breaks: 'a setting that says it has an effect, with none in the folder',
        patch: { 'store/plugins/timezone/effect.ts': null },
        says: [
            `${file}: a setting says \`effect: true\`, and the folder beside it holds no \`effect.ts\``,
        ],
    },
    {
        rule: 'S-08',
        breaks: 'an effect no setting of the manifest declares',
        patch: { [file]: timezone.replace('      effect: true\n', '') },
        says: [
            'store/plugins/timezone/effect.ts: an effect no setting of the manifest declares with `effect: true`',
        ],
    },
];
