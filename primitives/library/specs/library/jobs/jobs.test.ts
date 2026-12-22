import { background } from '@spwn/core/kernel/confirmation/context';

import { listed } from '../../../internal/application/listing.ts';
import { jobOf } from '../../../internal/domain/job.ts';
import { Clones } from '../__setup__/clones.adapter.ts';
import { Copies } from '../__setup__/copies.adapter.ts';
import { Mapped } from '../__setup__/filesystem.adapter.ts';

const card = [
    'tags: [Research, Data]',
    'icon: chart',
    'system: linux',
    'proof: proven',
    'accounts: {reporting: "vault:reporting"}',
].join('\n');

describe('jobs', () => {
    test('a copied card cannot give an owner file the proof of a job that ships', async () => {
        // Given - the same name and job card in both sources, and a file without a card
        const files = new Mapped({
            'machinefiles/chart.yaml': 'kind: machinefile\nsummary: Plot data.',
            'machinefiles/chart/job.yaml': card,
            'machinefiles/plain.yaml': 'kind: machinefile\nsummary: Start here.',
        });
        const sources = {
            index: {},
            clones: new Clones(),
            copies: new Copies(),
            followed: {
                list: async () => await Promise.resolve([]),
                get: async () => await Promise.reject(new Error('no shared sources')),
                follow: async () => await Promise.reject(new Error('no writes')),
                forget: async () => await Promise.reject(new Error('no writes')),
            },
            shipped: files,
            yours: {
                create: async () => await Promise.reject(new Error('no writes')),
                createEntry: async () => await Promise.reject(new Error('no writes')),
                folder: async () => await Promise.resolve(files),
                tree: () => files,
                where: (path: string) => path,
            },
        };

        // Then - only the built-in job has extra fields and its first tag is its sector
        const tree = await listed(sources, background(), { kind: 'machinefile', source: '' });
        expect(tree.sources.map((source) => source.kinds[0]?.files)).toStrictEqual([
            [
                { name: 'chart', summary: 'Plot data.' },
                { name: 'plain', summary: 'Start here.' },
            ],
            [
                {
                    name: '@spwn/chart',
                    summary: 'Plot data.',
                    sector: 'Research',
                    tags: ['Research', 'Data'],
                    proof: 'proven',
                    icon: 'chart',
                    system: 'linux',
                    accounts: { reporting: 'vault:reporting' },
                },
                { name: '@spwn/plain', summary: 'Start here.' },
            ],
        ]);
    });

    test.each(['reporting', 'vault:', 'vault:two words'])(
        'refuses an invalid account reference %s',
        (reference) => {
            // Given - an account that fails to name a vault entry
            const raw = new TextEncoder().encode(card.replace('vault:reporting', reference));

            // Then - no value from it reaches the listing
            expect(() => jobOf(raw)).toThrow('a job names each account by its vault reference');
        },
    );

    test.each([
        ['[Research, Data]', '[]'],
        ['proven', 'maybe'],
        ['linux', 'unknown'],
        ['chart', '""'],
    ])('refuses a malformed card in place of %s', (before, after) => {
        // Given - a shipped card without a usable sector, status, system or icon
        const raw = new TextEncoder().encode(card.replace(before, after));

        // Then - it cannot silently gain a default
        expect(() => jobOf(raw)).toThrow('a job needs an icon, a system, a proof status and tags');
    });
});
