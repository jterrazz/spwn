import type { Browser, Document } from '@spwn/core/extension';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { heldFolder } from '@spwn/test/run';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { libraryPage, openedFile } from '../library.ts';
import { fileOf, fleetOf, told } from './support/fleet.ts';
import { cleared } from './support/ground.ts';
import { shipped } from './support/shipped.ts';

afterEach(cleared);

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// value: the engine as it ships, composed in a fresh home of the proof's own, its memory open there as the engine
// opens it: what its page of `page` answers, and the acts it lets a face make.
async function shippedRead(page: string): Promise<readonly [string, readonly string[]]> {
    const home = heldFolder('l');
    homes.push(home);
    return await shippedAsk(home, 'pages.read', { page });
}

// value: one call asked of the engine as it ships, composed in the home handed, as a face asks it: what it answered,
// or the code it was refused with, and the acts it lets a face make.
async function shippedAsk(
    home: string,
    call: string,
    input: Readonly<Record<string, string>>,
): Promise<readonly [string, readonly string[]]> {
    const { core, forget } = await shipped(home);
    try {
        const asked = core.calls.find((one) => one.meta().name === call);
        const read = await asked
            ?.invoke(background(), JSON.stringify(input))
            .catch((error: unknown) =>
                error instanceof FailureError ? error.mode.code : 'failed',
            );
        return [typeof read === 'string' ? read : JSON.stringify(read), core.acts];
    } finally {
        await forget();
    }
}

// value: a Library of a plugin and a pack of the owner, an image and a plugin of Spwn, as `library list` answers it.
const sources = [
    {
        kinds: [
            { files: [{ name: 'my-tools', summary: 'my tools' }], kind: 'plugin' },
            { files: [{ name: 'web-tools', summary: 'web tools' }], kind: 'pack' },
        ],
        source: 'yours',
        writable: true,
    },
    {
        kinds: [
            { files: [{ name: '@spwn/ubuntu-24.04', summary: 'Ubuntu' }], kind: 'image' },
            { files: [{ name: '@spwn/git', summary: 'Git' }], kind: 'plugin' },
        ],
        source: 'spwn',
        writable: false,
    },
];

// value: the plugin of Spwn, as `library show` answers it, named by a pack of the owner.
const git = {
    kind: 'plugin',
    name: '@spwn/git',
    names: [],
    path: 'plugins/git.yaml',
    source: 'spwn',
    summary: 'Git',
    text: 'kind: plugin\ndescription: Git\n',
    usedBy: ['web-tools'],
};

// value: the plugin of the owner, as `library show` answers it, named by none.
const mine = {
    kind: 'plugin',
    name: 'my-tools',
    names: [],
    path: '/home/me/.spwn/plugins/my-tools.yaml',
    source: 'yours',
    summary: 'my tools',
    text: 'kind: plugin\n',
    usedBy: [],
};

function drawn(open: readonly object[], held: readonly object[] = sources): Document {
    return libraryPage.blocks(JSON.stringify({ opened: open, sources: held }));
}

function browserOf(page: Document): Browser {
    const [block] = page.blocks;
    if (block?.kind !== 'browser') {
        throw new Error('the Library is no browser');
    }
    return block;
}

describe('library', () => {
    test('the Library is a page read in the document pattern, its files opened under it', () => {
        // Given - the Library's page as the program lists it
        const page = libraryPage;

        // When - what lists it is read
        const listed = [page.id, page.group, page.pattern, page.opens, page.acts];

        // Then - it opens the Machine tree under no title, opens a file under its name, and declares its one act
        expect(listed).toStrictEqual([
            'library',
            '',
            'document',
            true,
            ['library.copy', 'library.new', 'sources.add'],
        ]);
    });

    test('the Library is the tree of its files in the order the demo shelves them, the open one current', () => {
        // Given - a Library of the owner's and of Spwn, the plugin of Spwn open
        const page = drawn([git]);

        // When - its tree is read
        const block = browserOf(page);
        const rows = block.rows.map((row) => [
            row.deep,
            row.label,
            row.small ?? '',
            row.page ?? '',
            row.current,
            row.unfolded,
        ]);

        // Then - yours then Spwn, each folder unfolded, each file opening its own page under the Library's
        expect(rows).toStrictEqual([
            [0, 'yours', 'your folder', '', false, undefined],
            [1, 'packs/', '', '', false, true],
            [2, 'web-tools', '', 'machine/library/yours/pack/web-tools', false, undefined],
            [1, 'plugins/', '', '', false, true],
            [2, 'my-tools', '', 'machine/library/yours/plugin/my-tools', false, undefined],
            [0, '@spwn', 'built in', '', false, undefined],
            [1, 'plugins/', '', '', false, true],
            [2, 'git', '', 'machine/library/spwn/plugin/git', true, undefined],
            [1, 'images/', '', '', false, true],
            [2, 'ubuntu-24.04', '', 'machine/library/spwn/image/ubuntu-24.04', false, undefined],
        ]);
        expect([page.says, page.none, block.sought.label, block.none]).toStrictEqual([
            'A bare name is a file of yours, @spwn/name ships with Spwn, @source/name is shared',
            'A file appears here as soon as one is written.',
            'Find a file',
            'No file has that name, and none holds it.',
        ]);
    });

    test('the Library heads its page with New file and Add a source, as the demo does, each waiting for its sheet', () => {
        // Given - a Library of the owner's and of Spwn, a file open
        const page = drawn([git]);

        // When - the acts of its head are read
        const head = page.actions;

        // Then - New file then Add a source, each the call the Library answers, drawn and taking no press until its sheet is built
        expect(head).toStrictEqual([
            {
                asks: { kind: 'none' },
                call: 'library.new',
                kind: 'call',
                label: 'New file',
                waits: 'Waits for the sheet that picks the kind of the file and types its name.',
                weight: 'primary',
            },
            {
                asks: { kind: 'none' },
                call: 'sources.add',
                kind: 'call',
                label: 'Add a source',
                waits: 'Waits for the sheet that types the name of the source and its git address.',
                weight: 'plain',
            },
        ]);
    });

    test("a file that is not the owner's is open read only beside the tree, with what names it, its text and its copy", () => {
        // Given - the plugin of Spwn open
        const { beside } = browserOf(drawn([git]));

        // When - what stands beside the tree is read
        const head = [beside.label, beside.mark, beside.says];
        const blocks = beside.blocks.map((one) => [one.kind, 'title' in one ? one.title : '']);
        const written = JSON.stringify(beside.blocks);

        // Then - read only, named by the owner's pack, which it opens, its text, and Copy to Yours on its name
        expect(head).toStrictEqual(['git', 'plugin', 'Plugin · @spwn/git · built in']);
        expect(blocks).toStrictEqual([
            ['notice', 'Read only'],
            ['table', 'Used by'],
            ['code', 'plugins/git.yaml'],
        ]);
        expect(
            [
                '"opens":"machine/library/yours/pack/web-tools"',
                '"text":"kind: plugin"',
                '"text":"description: Git"',
            ].map((one) => written.includes(one)),
        ).toStrictEqual([true, true, true]);
        expect(beside.actions).toStrictEqual([
            {
                asks: { kind: 'none' },
                call: 'library.copy',
                kind: 'call',
                label: 'Copy to Yours',
                target: '@spwn/git',
                weight: 'primary',
            },
        ]);
    });

    test('a file of the owner is open with no notice and no copy, and a Library with no file opens none', () => {
        // Given - the owner's plugin open, and a Library that holds nothing
        const open = browserOf(drawn([mine]));
        const none = browserOf(drawn([], []));

        // When - each is read
        const read = [
            open.beside.actions,
            open.beside.blocks.map((one) => one.kind),
            open.rows.find((row) => row.current)?.label,
        ];

        // Then - the owner's file offers nothing here and is the current row; the empty Library has no row and no file
        expect(read).toStrictEqual([[], ['words', 'code'], 'my-tools']);
        expect([none.rows, none.beside.label, none.beside.blocks]).toStrictEqual([[], '', []]);
    });

    test('the Library opens the file its page names under it, the first file when it names none, and none it does not hold', () => {
        // Given - names under the Library's page
        const names = [
            '',
            'spwn/plugin/git',
            'yours/plugin/my-tools',
            'spwn/plugin/none',
            'spwn/pack/git',
            'yours',
        ];

        // When - the file each opens is asked of the tree
        const opened = names.map((one) => openedFile(sources, one));

        // Then - the file of that source, kind and name, the first one drawn for none, and none for a name it does not hold
        expect(opened).toStrictEqual([
            'web-tools',
            '@spwn/git',
            'my-tools',
            undefined,
            undefined,
            undefined,
        ]);
        expect(openedFile([], '')).toBeUndefined();
    });

    test('the sources are shelved yours first, then each shared source, then Spwn, whatever order the Library answers', () => {
        // Given - a Library that answers a shared source first, then Spwn, then the owner's
        const answered = [
            {
                kinds: [{ files: [{ name: '@studio/starship', summary: '' }], kind: 'plugin' }],
                source: 'studio',
                writable: true,
            },
            ...sources.toReversed(),
        ];

        // When - its tree is drawn
        const roots = browserOf(drawn([], answered))
            .rows.filter((row) => row.deep === 0)
            .map((row) => [row.label, row.small]);

        // Then - yours, the shared source, then what Spwn ships
        expect(roots).toStrictEqual([
            ['yours', 'your folder'],
            ['@studio', 'shared'],
            ['@spwn', 'built in'],
        ]);
    });

    test('the engine as it ships reads a file of Spwn under the Library with its copy to Yours, an act it lets through', async () => {
        // Given - the engine as it ships, in a fresh home

        // When - the page of the plugin git of Spwn is read under the Library, as a face reads it
        const [read, acts] = await shippedRead('machine/library/spwn/plugin/git');

        // Then - read, its button copies that file to Yours, and the engine lets that act through
        expect(
            [
                '"state":"read"',
                '"call":"library.copy"',
                '"label":"Copy to Yours"',
                '"target":"@spwn/git"',
            ].map((one) => read.includes(one)),
        ).toStrictEqual([true, true, true, true]);
        expect(acts).toContain('library.copy');
    });

    // invariant: the engine as it ships refuses to open a folder under the data of any channel of the program, the
    // other channel's included, where that channel checks out and cleans its copies.
    test("the engine as it ships refuses to open a folder under the other channel's data", async () => {
        // Given - a fresh home whose release channel's data holds a folder of files
        const home = heldFolder('l');
        homes.push(home);
        const path = join(home, '.local', 'share', 'spwn', 'kept', 'fleet');
        mkdirSync(join(path, 'plugins'), { mode: 0o755, recursive: true });
        writeFileSync(join(path, 'plugins', 'lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");

        // When - the engine of this channel is asked to open it
        const [said] = await shippedAsk(home, 'sources.open', { name: 'fleet', path });

        // Then - it is refused as a folder no one opens
        expect(said).toBe('library.folder-refused');
    });

    test('a paired Mac never changes a file', async () => {
        // Given - the program as it ships
        const { fleet } = await fleetOf({ 'machinefiles/dev.yaml': fileOf('') });

        // When - its calls say which of them a paired Mac may ask
        const change = fleet.core.calls.find((one) => one.meta().name === 'library.change');
        await fleet.forget();

        // Then - this one is for the owner at this computer
        expect(change?.meta()).toMatchObject({ far: false, name: 'library.change' });
    }, 20_000);

    test('a file in a folder its owner made read only is not shown as writable', async () => {
        // Given - a folder of Machinefiles nobody may write in
        const { fleet, root } = await fleetOf({ 'machinefiles/dev.yaml': fileOf('') });
        chmodSync(join(root, 'machinefiles'), 0o555);

        // When - the file is shown
        const closed = await told(fleet, 'machinefile.show', { machinefile: '@fleet/dev' });
        chmodSync(join(root, 'machinefiles'), 0o755);
        await fleet.forget();

        // Then - it says so, with no command to change it
        expect(closed).toMatchObject({ file: '@fleet/dev', writable: false });
        expect(closed).not.toHaveProperty('change');
    }, 20_000);
});
