import { accountsMore, manifest, sound } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const named = (extension: string, entry: string): string =>
    `${extension}: has the name of what the plugin ${entry} gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store`;

const timezone = sound()['store/machines/plugins/timezone.yaml'] ?? '';

// value: crossings of V-04.
export const fixturesV04: readonly Fixture[] = [
    {
        rule: 'V-04',
        breaks: 'an extension named after a thing a machine can have',
        patch: {
            'store/machines/plugins/docker.yaml': 'kind: plugin\n',
            'packages/extensions/machines/docker/README.md': '# docker\n',
            'packages/extensions/machines/docker/extension.yaml': manifest('docker'),
            'packages/extensions/machines/docker/extension.ts': "import type { Api } from '@spwn/core/extension';\n",
        },
        says: [named('packages/extensions/machines/docker', 'store/machines/plugins/docker')],
    },
    {
        rule: 'V-04',
        breaks: 'an extension named after a command a plugin provides',
        patch: { 'store/machines/plugins/timezone.yaml': `${timezone}provides: [storage]\n` },
        says: [named('packages/extensions/machines/storage', 'store/machines/plugins/timezone')],
    },
];

const claims = (file: string): string =>
    `${file}: says \`lockdown\`: the proof of lockdown is the hypervisor's, and the document of an image never claims it`;

// value: crossings of S-07, and the image folder it walks whole.
export const fixturesS07: readonly Fixture[] = [
    {
        rule: 'S-07',
        breaks: 'an image whose document claims its own lockdown',
        patch: { 'store/machines/images/ubuntu.yaml': 'kind: image\nlockdown: proved\n' },
        says: [claims('store/machines/images/ubuntu.yaml')],
    },
    {
        rule: 'S-07',
        breaks: 'a document in a folder of an image that claims its lockdown',
        patch: { 'store/machines/images/ubuntu/cloud.yaml': 'kind: image\nlockdown: proved\n' },
        says: [claims('store/machines/images/ubuntu/cloud.yaml')],
    },
];

// value: the manifest of accounts that owns the kind of a sign-in, as the real one does.
const signingIn = manifest('accounts', accountsMore, 'kinds:\n    - sign-in\n');

// value: crossings of S-01.
export const fixturesS01: readonly Fixture[] = [
    {
        rule: 'S-01',
        breaks: 'an entry that is a folder with no file of its name',
        patch: {
            'store/machines/plugins/clock/entry.yaml':
                "kind: plugin\nsummary: 'The clock.'\nsettings:\n    - {name: clock, summary: 'The clock.'}\n",
        },
        says: [
            'store/machines/plugins/clock: an entry is one file, `plugins/<name>.yaml`, and a folder only carries the files of the entry named like it',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'a file of a kind that is no entry',
        patch: { 'store/machines/plugins/notes.md': 'soon\n' },
        says: ['store/machines/plugins/notes.md: a kind holds its entries, `<name>.yaml`, and its README alone'],
    },
    {
        rule: 'S-01',
        breaks: 'an entry filed under another kind',
        patch: { 'store/machines/plugins/timezone.yaml': 'kind: image\n' },
        says: ['store/machines/plugins/timezone.yaml: an entry declares its own kind, the one of its folder'],
    },
    {
        rule: 'S-01',
        breaks: 'an entry that says its name',
        patch: {
            'packages/extensions/machines/accounts/extension.yaml': signingIn,
            'packages/extensions/machines/accounts/store/sign-in/gh.yaml': 'kind: sign-in\nname: gh\n',
        },
        says: [
            'packages/extensions/machines/accounts/store/sign-in/gh.yaml: `name` is no key of an entry: it is named by its file, so remove the line',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'an extension that ships entries of a kind it does not declare',
        patch: { 'packages/extensions/machines/accounts/store/setting/timezone.yaml': 'kind: setting\n' },
        says: [
            'packages/extensions/machines/accounts/store/setting: an extension ships entries of the kinds it declares alone',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'an entry that is no document',
        patch: { 'store/machines/plugins/timezone.yaml': 'kind: [plugin\n' },
        says: ['store/machines/plugins/timezone.yaml: it is no document'],
    },
];

const owners = 'a template names an image and packs, a pack names plugins, a plugin names the plugins it requires';

// value: crossings of S-02.
export const fixturesS02: readonly Fixture[] = [
    {
        rule: 'S-02',
        breaks: 'a plugin that names a plugin pack',
        patch: { 'store/machines/plugins/timezone.yaml': `${timezone}packs: ['@spwn/tools']\n` },
        says: [
            `store/machines/plugins/timezone: names @spwn/tools under \`packs\`, which an entry of plugins never does: ${owners}`,
        ],
    },
    {
        rule: 'S-02',
        breaks: 'a plugin that requires a plugin the store does not hold',
        patch: { 'store/machines/plugins/timezone.yaml': `${timezone}requires: ['@spwn/ghost']\n` },
        says: [
            'store/machines/plugins/timezone: names @spwn/ghost under `requires`, which is no entry of store/machines/plugins',
        ],
    },
    {
        rule: 'S-02',
        breaks: 'a shipped plugin that names a file of the owner',
        patch: { 'store/machines/plugins/timezone.yaml': `${timezone}requires: [clock]\n` },
        says: [
            "store/machines/plugins/timezone: names clock under `requires`, which is a file of the owner: what ships names what ships, `'@spwn/clock'`",
        ],
    },
];
