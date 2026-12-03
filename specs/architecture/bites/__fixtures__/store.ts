import { manifest, sound } from '../../__fixtures__/sound.ts';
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

// value: the oracle's fixture of S-07 (`s07_lockdown_test.go`), under its name.
export const fixturesS07: readonly Fixture[] = [
    {
        rule: 'S-07',
        breaks: 'an image whose document claims its own lockdown',
        patch: { 'store/images/ubuntu.yaml': 'kind: image\nlockdown: proved\n' },
        says: [
            'store/images/ubuntu.yaml: says `lockdown`: the proof of lockdown is the hypervisor\'s, and the document of an image never claims it',
        ],
    },
];
