import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { carried, domains, effects } from '../../../store.ts';
import { refusal } from '../../__setup__/said.ts';

// value: the folder of every kind of the store, by its domain.
const kinds = new Set([
    'agents/agents',
    'agents/teams',
    'machines/images',
    'machines/machinefiles',
    'machines/packs',
    'machines/plugins',
    'machines/templates',
]);

// value: every file of a folder, as a path from the store, but what installing the workspace laid in it.
function filesOf(folder: string, from: string): string[] {
    return readdirSync(join(folder, from), { withFileTypes: true })
        .filter((one) => one.name !== 'node_modules')
        .flatMap((one) =>
            one.isDirectory() ? filesOf(folder, `${from}/${one.name}`) : [`${from}/${one.name}`],
        );
}

describe('carried', () => {
    test('the store carries seven effects, each named after the plugin it applies', () => {
        // Given - the effects the store lists

        // When - their names are read
        const names = effects.map((one) => one.name);

        // Then - they are the seven plugins whose setting needs more than a manifest, and each is sound
        expect(names).toStrictEqual([
            'authorized-key',
            'dock',
            'firewall',
            'git-identity',
            'git-signing',
            'never-sleeps',
            'restart-after-power-cut',
        ]);
        expect(effects.map((one) => one.sound())).toStrictEqual(effects.map(() => undefined));
    });

    test('every file of a folder of a kind is carried, and no other file of the store is', () => {
        // Given - every file of the store as the folder holds it, from its root
        const files = filesOf(join(import.meta.dirname, '../../..'), '.').map((path) =>
            path.slice(2),
        );

        // When - each is named as a file the program carries: a file of a domain by its kind, any other as it stands
        const addressed = files.map((path) => {
            const [domain = '', kind = '', ...rest] = path.split('/');
            return domains.get(kind) === domain ? [kind, ...rest].join('/') : path;
        });
        const said = addressed.map((path) => refusal(() => carried(path)));

        // Then - exactly the files of the seven folders are carried, README files and manifests alike, and the manifests are among them
        expect(files.filter((_, at) => said[at] === undefined)).toStrictEqual(
            files.filter(
                (path) =>
                    kinds.has(path.split('/', 2).join('/')) &&
                    !path.split('/').some((step) => step.startsWith('.') || step.startsWith('_')),
            ),
        );
        expect(files).toContain('machines/plugins/git-signing.yaml');
        expect(files).toContain('machines/images/ubuntu-24.04.yaml');
        expect(carried('machinefiles/developer.yaml')).toBe('machinefiles/developer.yaml');
        expect(files).toContain('zone.yaml');
    });
});
