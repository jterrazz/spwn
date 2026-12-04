import { accountsMore, manifest, sound } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const named = (extension: string, entry: string): string =>
    `${extension}: has the name of what the plugin ${entry} gives a machine: an extension adds a capability to the program, and a thing a machine can have is a plugin of the store`;

const timezone = sound()['store/plugins/timezone.yaml'] ?? '';

// value: the oracle's fixtures of V-04 (`v04_features_test.go`), under their names.
export const fixturesV04: readonly Fixture[] = [
    {
        rule: 'V-04',
        breaks: 'an extension named after a thing a machine can have',
        patch: {
            'store/plugins/docker.yaml': 'kind: plugin\n',
            'extensions/docker/README.md': '# docker\n',
            'extensions/docker/extension.yaml': manifest('docker'),
            'extensions/docker/extension.ts': "import type { Api } from '@spwn/core/extension';\n",
        },
        says: [named('extensions/docker', 'store/plugins/docker')],
    },
    {
        rule: 'V-04',
        breaks: 'an extension named after a command a plugin provides',
        patch: { 'store/plugins/timezone.yaml': `${timezone}provides: [storage]\n` },
        says: [named('extensions/storage', 'store/plugins/timezone')],
    },
];

const claims = (file: string): string =>
    `${file}: says \`lockdown\`: the proof of lockdown is the hypervisor's, and the document of an image never claims it`;

// value: the oracle's fixture of S-07 (`s07_lockdown_test.go`), under its name, and the image folder it walks whole.
export const fixturesS07: readonly Fixture[] = [
    {
        rule: 'S-07',
        breaks: 'an image whose document claims its own lockdown',
        patch: { 'store/images/ubuntu.yaml': 'kind: image\nlockdown: proved\n' },
        says: [claims('store/images/ubuntu.yaml')],
    },
    {
        rule: 'S-07',
        breaks: 'a document in a folder of an image that claims its lockdown',
        patch: { 'store/images/ubuntu/cloud.yaml': 'kind: image\nlockdown: proved\n' },
        says: [claims('store/images/ubuntu/cloud.yaml')],
    },
];

// value: the manifest of accounts that owns the kind of a sign-in, as the real one does.
const signingIn = manifest('accounts', accountsMore, 'kinds:\n    - sign-in\n');

// value: the oracle's fixtures of S-01 (`s01_stored_test.go`), under their names.
export const fixturesS01: readonly Fixture[] = [
    {
        rule: 'S-01',
        breaks: 'an entry that is a folder with no file of its name',
        patch: {
            'store/plugins/clock/entry.yaml':
                "kind: plugin\nsummary: 'The clock.'\nsettings:\n    - {name: clock, summary: 'The clock.'}\n",
        },
        says: [
            'store/plugins/clock: an entry is one file, `plugins/<name>.yaml`, and a folder only carries the files of the entry named like it',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'a file of a kind that is no entry',
        patch: { 'store/plugins/notes.md': 'soon\n' },
        says: ['store/plugins/notes.md: a kind holds its entries, `<name>.yaml`, and its README alone'],
    },
    {
        rule: 'S-01',
        breaks: 'an entry filed under another kind',
        patch: { 'store/plugins/timezone.yaml': 'kind: image\n' },
        says: ['store/plugins/timezone.yaml: an entry declares its own kind, the one of its folder'],
    },
    {
        rule: 'S-01',
        breaks: 'an entry that still says it is a kit',
        patch: { 'store/plugins/timezone.yaml': 'kind: kit\n' },
        says: [
            'store/plugins/timezone.yaml: `kind: kit` is no kind now: a kit is a plugin pack now: write `kind: pack`, in `packs/`',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'an entry that says its name',
        patch: {
            'extensions/accounts/extension.yaml': signingIn,
            'extensions/accounts/store/sign-in/gh.yaml': 'kind: sign-in\nname: gh\n',
        },
        says: [
            'extensions/accounts/store/sign-in/gh.yaml: `name` is no key of an entry: it is named by its file, so remove the line',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'an extension that ships entries of a kind it does not declare',
        patch: { 'extensions/accounts/store/setting/timezone.yaml': 'kind: setting\n' },
        says: [
            'extensions/accounts/store/setting: an extension ships entries of the kinds it declares alone',
        ],
    },
    {
        rule: 'S-01',
        breaks: 'an entry that is no document',
        patch: { 'store/plugins/timezone.yaml': 'kind: [plugin\n' },
        says: ['store/plugins/timezone.yaml: it is no document'],
    },
];

const owners = 'a template names an image and packs, a pack names plugins, a plugin names the plugins it requires';

// value: the oracle's fixtures of S-02 (`s02_nested_test.go`), under their names.
export const fixturesS02: readonly Fixture[] = [
    {
        rule: 'S-02',
        breaks: 'a plugin that names a plugin pack',
        patch: { 'store/plugins/timezone.yaml': `${timezone}packs: ['@spwn/tools']\n` },
        says: [
            `store/plugins/timezone: names @spwn/tools under \`packs\`, which an entry of plugins never does: ${owners}`,
        ],
    },
    {
        rule: 'S-02',
        breaks: 'a plugin that requires a plugin the store does not hold',
        patch: { 'store/plugins/timezone.yaml': `${timezone}requires: ['@spwn/ghost']\n` },
        says: [
            'store/plugins/timezone: names @spwn/ghost under `requires`, which is no entry of store/plugins',
        ],
    },
    {
        rule: 'S-02',
        breaks: 'a shipped plugin that names a file of the owner',
        patch: { 'store/plugins/timezone.yaml': `${timezone}requires: [clock]\n` },
        says: [
            "store/plugins/timezone: names clock under `requires`, which is a file of the owner: what ships names what ships, `'@spwn/clock'`",
        ],
    },
];

const plugin = sound()['core/plugin/plugin.ts'] ?? '';

// value: the oracle's fixtures of S-14 (`s14_retired_apart_test.go`), under their names.
export const fixturesS14: readonly Fixture[] = [
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones',
        patch: {
            'core/plugin/plugin.ts': `${plugin}import { retired as said } from '../kernel/schema/schema.ts';\nexport const gone = said('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that imports more than the schema',
        patch: {
            'core/plugin/retired.ts':
                "import { readFileSync } from 'node:fs';\nimport { retired as said } from '../kernel/schema/schema.ts';\nexport const retired = [said('colour', String(readFileSync))];\n",
        },
        says: [
            'core/plugin/retired.ts: imports [node:fs ../kernel/schema/schema.ts]: the list of retired keys imports the schema alone, and reads nothing',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones through the namespace of the schema',
        patch: {
            'core/plugin/plugin.ts': `${plugin}import * as schema from '../kernel/schema/schema.ts';\nexport const gone = schema.retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that requires more than the schema',
        patch: {
            'core/plugin/retired.ts':
                "import { retired as said } from '../kernel/schema/schema.ts';\nconst fs = require('node:fs');\nexport const retired = [said('colour', String(fs))];\n",
        },
        says: [
            'core/plugin/retired.ts: imports [../kernel/schema/schema.ts node:fs]: the list of retired keys imports the schema alone, and reads nothing',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that holds more than the schema by an import equal to a require',
        patch: {
            'core/plugin/retired.ts':
                "import { retired as said } from '../kernel/schema/schema.ts';\nimport fs = require('node:fs');\nexport const retired = [said('colour', String(fs))];\n",
        },
        says: [
            'core/plugin/retired.ts: imports [../kernel/schema/schema.ts node:fs]: the list of retired keys imports the schema alone, and reads nothing',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that imports more than the schema in place',
        patch: {
            'core/plugin/retired.ts':
                "import { retired as said } from '../kernel/schema/schema.ts';\nconst fs = await import('node:fs');\nexport const retired = [said('colour', String(fs))];\n",
        },
        says: [
            'core/plugin/retired.ts: imports [../kernel/schema/schema.ts node:fs]: the list of retired keys imports the schema alone, and reads nothing',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones through the schema it requires',
        patch: {
            'core/plugin/plugin.ts': `${plugin}const schema = require('../kernel/schema/schema.ts');\nexport const gone = schema.retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones through the schema it imports in place',
        patch: {
            'core/plugin/plugin.ts': `${plugin}const schema = await import('../kernel/schema/schema.ts');\nexport const gone = schema.retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key taken out of the schema it imports in place',
        patch: {
            'core/plugin/plugin.ts': `${plugin}const { retired: said } = await import('../kernel/schema/schema.ts');\nexport const gone = said('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones through the schema held by an import equal to a require',
        patch: {
            'core/plugin/plugin.ts': `${plugin}import schema = require('../kernel/schema/schema.ts');\nexport const gone = schema.retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones through the schema it requires after declaring its name',
        patch: {
            'core/plugin/plugin.ts': `${plugin}let schema;\nschema = require('../kernel/schema/schema.ts');\nexport const gone = schema.retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones through the default of the schema it imports in place',
        patch: {
            'core/plugin/plugin.ts': `${plugin}const schema = (await import('../kernel/schema/schema.ts')).default;\nexport const gone = schema.retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a retired key written among the live ones on the schema it imports in place, with no name',
        patch: {
            'core/plugin/plugin.ts': `${plugin}export const gone = (await import('../kernel/schema/schema.ts')).retired('colour', 'it is gone');\n`,
        },
        says: [
            'core/plugin/plugin.ts: names a retired key: the keys a document no longer has are one list, in the `retired.ts` beside its description',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that loads a module it does not name',
        patch: {
            'core/plugin/retired.ts':
                "import { retired as said } from '../kernel/schema/schema.ts';\nconst named = 'node:fs';\nconst fs = await import(named);\nexport const retired = [said('colour', String(fs))];\n",
        },
        says: [
            'core/plugin/retired.ts: imports [../kernel/schema/schema.ts ]: the list of retired keys imports the schema alone, and reads nothing',
        ],
    },
    {
        rule: 'S-14',
        breaks: 'a list of retired keys that requires a module it does not name',
        patch: {
            'core/plugin/retired.ts':
                "import { retired as said } from '../kernel/schema/schema.ts';\nconst named = 'node:fs';\nconst fs = require(named);\nexport const retired = [said('colour', String(fs))];\n",
        },
        says: [
            'core/plugin/retired.ts: imports [../kernel/schema/schema.ts ]: the list of retired keys imports the schema alone, and reads nothing',
        ],
    },
];
