import { settled } from '@spwn/test/double';

import { defineKey } from '../../../../../extension/key.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { refused } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { greeting, projectOf } from '../../../__tests__/machinefile/proofs.ts';
import { forFleet } from '../../../composition.ts';
import type { Library, Pieces } from '../../../composition.ts';

const encoder = new TextEncoder();
const absent = new Mode({
    code: 'library.no-file',
    repair: 'name one that is there',
    type: refused,
    when: 'no file of that name',
});

const keys = [
    greeting,
    ...['image', 'packs', 'plugins', 'protected', 'size', 'spwn'].map((name) =>
        defineKey({
            name,
            wanted: wire.any(),
            plan: async () => await Promise.resolve([]),
        }),
    ),
];

// value: a source whose `dev` takes its size and its packs from `base`, and lists its own plugins.
const texts = new Map([
    [
        '@fleet/dev',
        "kind: machinefile\nsummary: 'Dev.'\nextends: base\nimage: '@spwn/ubuntu'\nplugins:\n  - git\n  - cask: zed\n  - lost\ngreeting: hi\n",
    ],
    [
        '@fleet/base',
        "kind: machinefile\nsummary: 'Base.'\nsize: { cpus: 4, memory: 8GB }\npacks: [tools, '@spwn/git']\n",
    ],
    ['@fleet/loop', "kind: machinefile\nsummary: 'Loop.'\nextends: loop\ngreeting: hi\n"],
    [
        '@fleet/boss',
        "kind: machinefile\nsummary: 'Boss.'\nextends: kept\nspwn: { scopes: ['machines:manage'] }\n",
    ],
    ['@fleet/kept', "kind: machinefile\nsummary: 'Kept.'\nprotected: true\nspwn: [odd]\n"],
    [
        '@fleet/open',
        "kind: machinefile\nsummary: 'Open.'\nextends: kept\nprotected: false\nspwn: {}\n",
    ],
    ['@fleet/torn', 'kind: [\n'],
]);

const library: Library = async (_context, name) => {
    const raw = texts.get(name);
    return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
};

const kindsOf = new Map([
    ['@fleet/git', 'plugin'],
    ['@fleet/tools', 'pack'],
    ['@spwn/git', 'plugin'],
]);

const piece: Pieces = async (_context, name) => {
    const kind = kindsOf.get(name) ?? (texts.has(name) ? 'machinefile' : undefined);
    if (kind === undefined) {
        throw absent.of(name);
    }
    return await Promise.resolve({
        kind,
        name,
        names: kind === 'pack' ? ['@spwn/git', '@fleet/git'] : [],
        path: `/src/${name}`,
        source: name.slice(1, name.indexOf('/')),
        sum: 'sum',
        summary: `About ${name}`,
        title: `The ${name}`,
        writable: true,
    });
};

async function fleet(writable = true) {
    const project = await projectOf({ 'dev.yaml': 'greeting: hi\n' });
    return forFleet({
        keys,
        library,
        open: async () => await Promise.reject(new Error('a machine was asked')),
        piece: async (context, name) => ({ ...(await piece(context, name)), writable }),
        project: project.files,
        root: undefined,
    });
}

async function shown(machinefile: string): Promise<unknown> {
    const { calls } = await fleet();
    const show = calls.find((one) => one.meta().name === 'machinefile.show');
    return await show?.invoke(background(), JSON.stringify({ machinefile }));
}

describe('showing', () => {
    afterEach(settled);

    test('a Machinefile shows its base, image, size, packs opened and plugins, each with the file and the source it is from', async () => {
        // Given - a file that takes its size and packs from its parent, and no machine to ask
        const read = await shown('@fleet/dev');

        // Then - each part says the file that lists it and the source it lives in, and a piece that is not there why
        const git = { name: '@fleet/git', source: 'fleet', title: 'The @fleet/git' };
        const shipped = { name: '@spwn/git', source: 'spwn', title: 'The @spwn/git' };
        expect(read).toStrictEqual({
            change: `${program} library change @fleet/dev`,
            extends: ['@fleet/base'],
            file: '@fleet/dev',
            image: { from: '@fleet/dev', name: '@spwn/ubuntu' },
            others: [{ from: '@fleet/dev', key: 'greeting' }],
            packs: [
                {
                    from: '@fleet/base',
                    name: '@fleet/tools',
                    plugins: [shipped, git],
                    source: 'fleet',
                    title: 'The @fleet/tools',
                },
                {
                    ...shipped,
                    from: '@fleet/base',
                    plugins: [],
                    problem: 'it is of kind plugin, where a pack goes',
                },
            ],
            path: '/src/@fleet/dev',
            plugins: [
                { ...git, from: '@fleet/dev' },
                { from: '@fleet/dev', name: 'zed', source: '', title: 'zed', via: 'cask' },
                {
                    from: '@fleet/dev',
                    name: '@fleet/lost',
                    problem: 'no file of that name: @fleet/lost',
                    source: '',
                    title: '@fleet/lost',
                },
            ],
            refused: [],
            size: { cpus: 4, from: '@fleet/base', memory: '8GB' },
            sum: 'sum',
            summary: 'About @fleet/dev',
            writable: true,
        });
    });

    test('a Machinefile that is refused still shows what it says itself, and why', async () => {
        // Given - a file that extends itself, one that is no YAML, and one of the project
        const [loop, torn, own] = [
            await shown('@fleet/loop'),
            await shown('@fleet/torn'),
            await shown('dev.yaml'),
        ];

        // Then - the first says its keys and the loop, the second only why, and a path is not changed by a call
        expect(loop).toMatchObject({
            others: [{ from: '@fleet/loop', key: 'greeting' }],
            refused: [{ place: '' }],
        });
        expect(torn).toMatchObject({
            others: [],
            refused: [{ place: '' }],
            summary: 'About @fleet/torn',
        });
        expect(own).toMatchObject({ file: 'dev.yaml', refused: [], writable: false });
        expect(own).not.toHaveProperty('change');
    });

    test('a Machinefile says the scopes and the protection it gives, each with the file that says it', async () => {
        // Given - a file that gives a scope and takes its protection from its parent, whose own scopes are of no form
        const [boss, kept] = [await shown('@fleet/boss'), await shown('@fleet/kept')];

        // Then - both are said beside their file, and what is of no form stays among the other keys
        expect(boss).toMatchObject({
            others: [],
            protected: { from: '@fleet/kept', value: true },
            scopes: { from: '@fleet/boss', names: ['machines:manage'] },
        });
        expect(kept).toMatchObject({ others: [{ from: '@fleet/kept', key: 'spwn' }] });
        expect(kept).not.toHaveProperty('scopes');
    });

    test('a file that lifts the protection of its parent is shown as not protected', async () => {
        // Given - a parent that protects the machine, and a file over it that does not

        // When - the file is shown
        const open = await shown('@fleet/open');

        // Then - its own word is the one said
        expect(open).toMatchObject({ protected: { from: '@fleet/open', value: false } });
    });

    test('a Machinefile nobody gives is refused', async () => {
        // Given - a name no source holds
        // Then - it is refused by its name
        await expect(shown('@fleet/none')).rejects.toThrow('@fleet/none');
    });

    test('a file is judged with no machine, by what gives each key and what its owners refuse', async () => {
        // Given - a file whose key nobody owns, beside one every owner reads
        texts.set('@fleet/odd', "kind: machinefile\nsummary: 'Odd.'\nnothing: 1\n");
        const { judged } = await fleet();

        // When - both are judged
        const [dev, odd, loop] = [
            await judged(background(), '@fleet/dev'),
            await judged(background(), '@fleet/odd'),
            await judged(background(), '@fleet/loop'),
        ];

        // Then - the first is planned, the second says its key, and the third has no chain to give
        expect([dev.refused, dev.given?.get('size')?.file]).toStrictEqual([[], '@fleet/base']);
        expect(odd.refused.join(' ')).toContain('nothing:');
        expect([loop.given, loop.refused.length]).toStrictEqual([undefined, 1]);
    });

    test('a judgement names what nothing holds, and what the file is made of', async () => {
        // Given - a file of a base no source holds
        texts.set('@fleet/far', "kind: machinefile\nsummary: 'Far.'\nextends: gone\n");
        const { judged } = await fleet();

        // When - it is judged beside one that reads and one refused for another reason
        const [far, dev, loop] = [
            await judged(background(), '@fleet/far'),
            await judged(background(), '@fleet/dev'),
            await judged(background(), '@fleet/loop'),
        ];

        // Then - the name alone is given, and the parts are those of the composition
        expect([far.absent, dev.absent, loop.absent]).toStrictEqual([
            '@fleet/gone',
            undefined,
            undefined,
        ]);
        await expect(dev.parts?.()).resolves.toMatchObject({
            extends: ['@fleet/base'],
            others: [{ from: '@fleet/dev', key: 'greeting' }],
            packs: [{ name: '@fleet/tools', plugins: [{}, {}] }, {}],
        });
        // invariant: a bare pack or plugin is read as its own source's.
        expect(dev.given?.get('packs')?.document).toBe('["@fleet/tools","@spwn/git"]');
        expect(dev.given?.get('plugins')?.document).toBe(
            '["@fleet/git",{"cask":"zed"},"@fleet/lost"]',
        );
    });

    test('a file nobody may write is shown with no command to change it', async () => {
        // Given - a file whose rights its owner took away
        const { calls } = await fleet(false);
        const show = calls.find((one) => one.meta().name === 'machinefile.show');

        // When - it is shown
        const read = await show?.invoke(
            background(),
            JSON.stringify({ machinefile: '@fleet/dev' }),
        );

        // Then - it says so
        expect(read).toMatchObject({ writable: false });
        expect(read).not.toHaveProperty('change');
    });
});
