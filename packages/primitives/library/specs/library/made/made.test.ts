import { background } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { readFileSync } from 'node:fs';

import { world } from '../../../__tests__/library/world.ts';
import type { NewInput } from '../../../contract/inputs.ts';
import { errNoFolder, ForeignError } from '../../../contract/ports.ts';
import { errExists } from '../../../internal/application/gateway/gateways.ts';
import type { Verdict } from '../../../internal/application/gateway/gateways.ts';
import { scopes } from '../../../internal/domain/composed.ts';
import type { Parts } from '../../../internal/domain/composed.ts';

const context = background();
const encoder = new TextEncoder();

const draft = `kind: machinefile
summary: 'Draft.'

extends: '@fleet/base'
plugins: [lint]
`;

const asked = (input: Partial<NewInput> = {}): NewInput => ({
    kind: 'machinefile',
    name: '@fleet/draft',
    seen: '',
    text: draft,
    ...input,
});

const from = '@fleet/base';
const parts: Parts = {
    extends: [from],
    image: { from, name: '@spwn/ubuntu' },
    others: [
        { from, key: 'signins' },
        { from: '@fleet/draft', key: 'checks' },
    ],
    packs: [
        {
            from,
            name: '@fleet/tools-base',
            plugins: [{ name: '@spwn/git' }, { name: '@fleet/lint' }],
        },
    ],
    plugins: [{ from: '@fleet/draft', name: '@fleet/lint' }],
    protected: { from: '@fleet/draft', value: true },
    scopes: { from, names: ['machines:view'] },
    size: { cpus: 2, disk: '40G', from, memory: '4G' },
};

// value: what the brick that plans says of the draft: what its base gives it, and what it asks itself.
const resolved: Verdict = {
    given: new Map([
        [
            'plugins',
            {
                document: '["lint",{"name":"node","version":"24"},{"brew":"jq"}]',
                file: '@fleet/draft',
            },
        ],
    ]),
    parts: async () => await Promise.resolve(parts),
    reached: ['@fleet/draft'],
    refused: [],
};

type World = ReturnType<typeof world>;
const resolving = (): World => world({ verdict: () => resolved });

// value: why a call is refused, as a person reads it: its code, its cause, then what it means.
async function refusedBy(asking: Promise<unknown>): Promise<string> {
    try {
        await asking;
        return 'none';
    } catch (error) {
        const failure = held(error);
        return `${failure?.message ?? String(error)} | ${failure?.mode.when ?? ''}`;
    }
}

// value: the names a folder holds, to prove nothing was written.
const namesIn = ({ fleet }: World): readonly string[] => [...fleet.files.keys()];

describe('made', () => {
    test('the plan says the folder, the whole text and what it comes to, and writes nothing', async () => {
        // Given - a draft that builds on a file of the folder
        const given = resolving();
        const before = namesIn(given);

        // When - its plan is asked
        const plan = await given.library.making(context, asked());

        // Then - every line is said, the blank one too, then each part and the file it comes from
        expect(plan.writes).toStrictEqual(['/work/fleet/machinefiles/draft.yaml']);
        expect(plan.steps).toStrictEqual([
            'Add line 1: kind: machinefile',
            "Add line 2: summary: 'Draft.'",
            'Add line 3: ',
            "Add line 4: extends: '@fleet/base'",
            'Add line 5: plugins: [lint]',
            'Base: @fleet/base',
            'Image: @spwn/ubuntu, from @fleet/base',
            'Size: 2 processors; 4G of memory; 40G of disk, from @fleet/base',
            'What it may ask of Spwn: it looks at the machines, from @fleet/base',
            'Protected from deletion: yes',
            'Packs: @fleet/tools-base (@spwn/git, @fleet/lint), from @fleet/base',
            'Plugins: @fleet/lint; @fleet/node 24; jq by brew',
            'Other keys: signins, from @fleet/base; checks',
        ]);
        expect(namesIn(given)).toStrictEqual(before);
    });

    test('the text written is the text given, to the byte, and its path is answered', async () => {
        // Given - a draft and the digest of its plan
        const given = resolving();
        const { digest = '' } = await given.library.making(context, asked());

        // When - it is written as the plan said
        const made = await given.library.new(context, asked({ seen: digest }));

        // Then - the answer names the file, which holds the draft
        expect(made).toStrictEqual({
            name: '@fleet/draft',
            path: '/work/fleet/machinefiles/draft.yaml',
        });
        expect(given.fleet.text('machinefiles/draft.yaml')).toBe(draft);
    });

    test('the digest of a plan is that of its folder too', async () => {
        // Given - one folder opened at two paths, and one path opened under two names
        const pack = { kind: 'pack', text: 'kind: pack\n' };
        const digestOf = async (name: string, path: string): Promise<string | undefined> => {
            const { library } = world({ fleets: [{ name, path }] });
            const input = asked({ ...pack, name: `@${name}/draft` });
            const plan = await library.making(context, input);
            return plan.digest;
        };

        // When - the same pack is foretold in each
        const digest = await digestOf('fleet', '/work/fleet');
        const [moved, renamed, again] = [
            await digestOf('fleet', '/work/moved'),
            await digestOf('team', '/work/fleet'),
            await digestOf('fleet', '/work/fleet'),
        ];

        // Then - the path alone changes the digest, the name alone too, and nothing else does
        expect(digest).toMatch(/^[\da-f]{64}$/u);
        expect([moved, renamed]).not.toContain(digest);
        expect(again).toBe(digest);
    });

    test('a bare name is made in the folder of the person', async () => {
        // Given - a draft with a bare name
        const given = resolving();
        await given.library.new(
            context,
            asked({ name: 'mine', text: 'kind: machinefile\nsummary: Mine.\n' }),
        );

        // Then - it is among the files of the person
        expect(given.yours.text('machinefiles/mine.yaml')).toContain('Mine.');
    });

    test.each<readonly [string, Partial<NewInput>, Partial<Verdict>]>([
        ['another text', { text: `${draft}# more\n` }, {}],
        ['another name', { name: '@fleet/other' }, {}],
        ['another folder', { name: 'draft' }, {}],
        [
            'another value of a key that is only named',
            {},
            {
                given: new Map([
                    ...(resolved.given ?? []),
                    ['signins', { document: '["gitlab"]', file: '@fleet/base' }],
                ]),
            },
        ],
        [
            'another meaning',
            {},
            { parts: async () => await Promise.resolve({ ...parts, extends: [] }) },
        ],
    ])('a plan read for %s writes nothing', async (_what, input, verdict) => {
        // Given - the digest of a plan, then one of its parts moved
        let now = resolved;
        const given = world({ verdict: () => now });
        const { digest = '' } = await given.library.making(context, asked());
        const before = [...namesIn(given), ...given.yours.files.keys()];
        now = { ...resolved, ...verdict };

        // When - the write is asked with that digest
        const said = await refusedBy(
            given.library.new(context, asked({ seen: digest, text: draft, ...input })),
        );

        // Then - it is refused, and both folders hold what they held
        expect(said).toMatch(/^library\.meanwhile: .*what the plan said, so no file was made$/u);
        expect([...namesIn(given), ...given.yours.files.keys()]).toStrictEqual(before);
    });

    test('a plan is no longer that of a draft once a name it gives is gone', async () => {
        // Given - the digest of a plan, then a plugin that is taken out of the folder
        const given = resolving();
        const { digest = '' } = await given.library.making(context, asked());
        given.fleet.files.delete('plugins/lint.yaml');
        const said = await refusedBy(given.library.new(context, asked({ seen: digest })));

        // Then - it is refused
        expect(said).toMatch(/^library\.meanwhile: /u);
    });

    test.each([
        ['the same name', 'machinefiles/draft.yaml'],
        ['the same name of another kind', 'packs/draft.yaml'],
        ['the same name in capitals, which one disk takes for it', 'machinefiles/Draft.YAML'],
    ])('a file of %s is never replaced', async (_what, file) => {
        // Given - a file that stands
        const given = resolving();
        given.fleet.files.set(file, encoder.encode('kind: pack\n'));

        // When - a draft is foretold, then written, under that name
        const said = [
            await refusedBy(given.library.making(context, asked())),
            await refusedBy(given.library.new(context, asked())),
        ];

        // Then - both are refused and the file is as it was
        expect(said.map((one) => one.split(' | ')[0])).toStrictEqual([
            'library.exists: @fleet/draft',
            'library.exists: @fleet/draft',
        ]);
        expect(given.fleet.text(file)).toBe('kind: pack\n');
    });

    test.each([
        ['../draft'],
        ['@fleet/../draft'],
        ['@fleet/a/b'],
        ['@fleet/.draft'],
        ['@fleet/a..b'],
        ['@fleet/Draft'],
        ['@fleet/dra\nft'],
        ['@fleet/'],
        ['@spwn/draft'],
        ['/work/draft'],
        [String.raw`a\b`],
    ])('the name %j leaves no folder', async (name) => {
        // Given - a name that is a path, or none of the Library
        const given = resolving();
        const before = namesIn(given);
        const said = await refusedBy(given.library.new(context, asked({ name })));

        // Then - it is refused, and nothing is written
        expect(said).toMatch(/^library\.bad-name: /u);
        expect(namesIn(given)).toStrictEqual(before);
    });

    test.each([
        ['line 1: it is not YAML: did not find expected node content', 'kind: [\n'],
        [
            'line 3: `a` is written twice, the first time at line 2',
            'kind: machinefile\na: 1\na: 2\n',
        ],
        ['it has no `kind`', 'summary: No kind.\n'],
        ['line 2: it says `kind: pack`', 'summary: A.\nkind: pack\n'],
        ['line 2: `name` is no key', 'kind: machinefile\nname: draft\n'],
        ['line 3: names `A B`, which is no name', "kind: machinefile\npacks:\n  - 'A B'\n"],
        ['line 2: it holds a character nobody sees, U+202E', 'kind: machinefile\n# \u202Egnp\n'],
        ['line 2: it holds a character nobody sees, U+0007', 'kind: machinefile\n\u0007\n'],
        ['it holds half a character', 'kind: machinefile\n# \uD800\n'],
        ['it is longer than 1 MiB', `kind: machinefile\n# ${'a'.repeat(1_048_576)}\n`],
        ['it has no `kind`', ''],
    ])('a text that is not valid is refused: %s', async (reason, text) => {
        // Given - a folder that reads well
        const given = resolving();
        const before = namesIn(given);
        const said = await refusedBy(given.library.new(context, asked({ text })));

        // Then - the line and the cause are said, and nothing is written
        expect(said).toContain(`library.invalid: @fleet/draft: ${reason}`);
        expect(said).toContain('the text is no valid file of that kind, so no file was made');
        expect(namesIn(given)).toStrictEqual(before);
    });

    test('a text no machine can be planned from is refused, with the line of the key', async () => {
        // Given - a draft the brick that plans refuses
        const given = world({ judge: () => ['plugins: lint is asked twice'] });
        const said = await refusedBy(given.library.making(context, asked()));

        // Then - the line of its key is said
        expect(said).toBe(
            'library.value-refused: @fleet/draft: line 5: plugins: lint is asked twice | no machine could be planned from this text, so no file was made',
        );
    });

    test('a name nothing here holds is said in the plan, and the file may be written', async () => {
        // Given - a draft that names a plugin the folder does not hold, and one of a folder that is not open
        const given = world({
            absent: '@fleet/gone',
            judge: (raw) => (raw.includes('gone') ? ['plugins: no file of that name'] : []),
        });
        const text = "kind: machinefile\nplugins: [gone]\npacks: ['@away/tools']\n";

        // When - it is foretold, then written
        const { steps } = await given.library.making(context, asked({ text }));
        await given.library.new(context, asked({ text }));

        // Then - each missing name is said, with where it was looked for
        expect(steps.filter((one) => one.startsWith('Not found'))).toStrictEqual([
            'Not found: it names `@away/tools`, and this Mac follows no source `away`',
            'Not found: it names `gone`, which fleet does not hold',
        ]);
        expect(given.fleet.text('machinefiles/draft.yaml')).toBe(text);
    });

    test('what a base nobody can read gives is said to be unknown', async () => {
        // Given - a base that cannot be read
        const given = world({
            verdict: () => ({
                reached: [],
                refused: [],
                unread: 'library.unreadable: @fleet/base',
            }),
        });
        const { steps } = await given.library.making(context, asked());

        // Then - the plan says so, and guesses nothing
        expect(steps.at(-1)).toBe(
            'What it comes to cannot be known: library.unreadable: @fleet/base',
        );
    });

    test.each([
        [
            'full',
            new ForeignError('the disk is full', 'full'),
            'library.unreadable',
            'the disk is full, so no file was made',
        ],
        [
            'read only',
            new ForeignError('it is read only', 'locked'),
            'library.unreadable',
            'the folder is locked or read only, so no file was made',
        ],
        [
            'gone',
            errNoFolder,
            'library.unreadable',
            'the folder is not there any more, so no file was made',
        ],
        [
            'now a link',
            new ForeignError('it now leads away', 'moved'),
            'library.folder-foreign',
            'the path leads somewhere else than the folder itself',
        ],
        ['taken meanwhile', errExists, 'library.exists', 'a file already holds that name there'],
    ])(
        'a folder that is %s as the file is written has its own sentence',
        async (_what, error, code, when) => {
            // Given - a folder that read well, and fails as the file is made
            const given = resolving();
            given.fails.create = error;
            const before = namesIn(given);

            // When - the draft is written
            const said = await refusedBy(given.library.new(context, asked()));

            // Then - the refusal says it, and no file is left
            expect(said).toContain(code);
            expect(said).toContain(when);
            expect(namesIn(given)).toStrictEqual(before);
        },
    );

    test('a scope is said in the words its own contract has', () => {
        // Given - the contract of the scopes, and the words of a plan
        const file = '../../../../../core/machine/scope/contract/scope.ts';
        const contract = readFileSync(new URL(file, import.meta.url), 'utf8');

        // When - the contract is read for each scope and its words
        const told = [...contract.matchAll(/says: '(?<says>[^']+)', value: '(?<value>[^']+)'/gu)];

        // Then - the plan holds the same, and no other
        expect(told.map(({ groups }) => [groups?.value, groups?.says])).toStrictEqual([...scopes]);
    });
});
