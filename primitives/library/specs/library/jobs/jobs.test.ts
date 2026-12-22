import { background } from '@spwn/core/kernel/confirmation/context';

import { listed, shownOf } from '../../../internal/application/listing.ts';
import { jobOf } from '../../../internal/domain/job.ts';
import { titlesOf } from '../../../internal/domain/titles.ts';
import { Clones } from '../__setup__/clones.adapter.ts';
import { Copies } from '../__setup__/copies.adapter.ts';
import { Mapped } from '../__setup__/filesystem.adapter.ts';

const card = [
    'title: Data reporter',
    'tags: [Research, Data]',
    'icon: chart',
    'system: linux',
    'proof: proven',
    'accounts: {reporting: "vault:reporting", bank: "vault:bank"}',
    'start: {waits: [reporting], sample: "Draws one chart."}',
].join('\n');

// value: one tree of files read both as the owner's and as what ships, with the names the store gives.
function sourcesOf(files: Mapped, titles = '') {
    return {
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
        titles: titles === '' ? undefined : titlesOf(titles),
        yours: {
            create: async () => await Promise.reject(new Error('no writes')),
            createEntry: async () => await Promise.reject(new Error('no writes')),
            folder: async () => await Promise.resolve(files),
            tree: () => files,
            where: (path: string) => path,
        },
    };
}

describe('jobs', () => {
    test('a copied card cannot give an owner file the proof of a job that ships', async () => {
        // Given - the same name and job card in both sources, and a file without a card
        const files = new Mapped({
            'machinefiles/chart.yaml': 'kind: machinefile\nsummary: Plot data.',
            'machinefiles/chart/job.yaml': card,
            'machinefiles/plain.yaml': 'kind: machinefile\nsummary: Start here.',
        });
        const sources = sourcesOf(files);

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
                    title: 'Data reporter',
                    sector: 'Research',
                    tags: ['Research', 'Data'],
                    proof: 'proven',
                    icon: 'chart',
                    system: 'linux',
                    accounts: { reporting: 'vault:reporting', bank: 'vault:bank' },
                },
                { name: '@spwn/plain', summary: 'Start here.' },
            ],
        ]);
    });

    test('a file has the name it says, and what ships the one the store gives it', async () => {
        // Given - a file that names itself, one the store names, and one nobody names
        const files = new Mapped({
            'packs/base.yaml': 'kind: pack\ntitle: The basics\nsummary: Start.',
            'plugins/gh.yaml': 'kind: plugin\nsummary: GitHub.',
            'plugins/odd.yaml': 'kind: plugin\ntitle: 7\nsummary: Odd.',
        });
        const sources = sourcesOf(files, 'plugins: {gh: GitHub CLI}');

        // When - the tree is listed
        const tree = await listed(sources, background(), { kind: '', source: '' });
        const titles = tree.sources.map((source) =>
            source.kinds.flatMap((kind) => kind.files.map((file) => [file.name, file.title])),
        );

        // Then - the store names its own files alone, and a file nobody names has no title
        expect(titles).toStrictEqual([
            [
                ['gh', undefined],
                ['odd', undefined],
                ['base', 'The basics'],
            ],
            [
                ['@spwn/gh', 'GitHub CLI'],
                ['@spwn/odd', undefined],
                ['@spwn/base', 'The basics'],
            ],
        ]);
    });

    test.each([
        '[gh]',
        'tools: {gh: GitHub}',
        'plugins: [gh]',
        'plugins: {gh: 7}',
        'plugins: {gh: ""}',
    ])('refuses the names of the store written as %s', (written) => {
        // Given - names under no kind of the Library, or that are no text

        // Then - the whole file is refused
        expect(() => titlesOf(written)).toThrow(TypeError);
    });

    test('only a job that ships says how it starts', async () => {
        // Given - the same name and job card in both sources, and a shipped file without a card
        const files = new Mapped({
            'machinefiles/chart.yaml': 'kind: machinefile\nsummary: Plot data.',
            'machinefiles/chart/job.yaml': card,
            'machinefiles/plain.yaml': 'kind: machinefile\nsummary: Start here.',
        });
        const sources = sourcesOf(files);

        // When - each is shown
        const [job, own, plain] = await Promise.all(
            ['@spwn/chart', 'chart', '@spwn/plain'].map(
                async (name) => await shownOf(sources, background(), name),
            ),
        );

        // Then - the shipped job says what it waits for and what its sample does
        expect(job?.start).toStrictEqual({ waits: ['reporting'], sample: 'Draws one chart.' });
        expect([own, plain].map((one) => one !== undefined && 'start' in one)).toStrictEqual([
            false,
            false,
        ]);
    });

    test.each([
        ['[reporting], sample', '[github], sample'],
        ['[reporting], sample', 'reporting, sample'],
        ['"Draws one chart."', '""'],
    ])('refuses a start in place of %s', (before, after) => {
        // Given - a job that waits for an account it does not name, or a sample nobody describes
        const raw = new TextEncoder().encode(card.replace(before, after));

        // Then - a person is never told to wait for it
        expect(() => jobOf(raw)).toThrow('a job says which of its accounts it waits for');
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
        ['icon: chart', 'icon: ""'],
        ['Data reporter', '""'],
    ])('refuses a malformed card in place of %s', (before, after) => {
        // Given - a shipped card without a usable sector, status, system or icon
        const raw = new TextEncoder().encode(card.replace(before, after));

        // Then - it cannot silently gain a default
        expect(() => jobOf(raw)).toThrow(
            'a job needs a title, an icon, a system, a proof status and tags',
        );
    });
});
