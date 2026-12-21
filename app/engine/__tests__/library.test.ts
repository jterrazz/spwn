import { createSystem, realKernel } from '@spwn/core/engine/system';
import type { Browser, Document } from '@spwn/core/extension';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { libraryPage, openedFile } from '../library.ts';
import { anew, composing } from '../shipped.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the engine as it ships, composed in a fresh home of the proof's own, its memory open there as the engine
// opens it: what its page of `page` answers, and the acts it lets a face make.
async function shippedRead(page: string): Promise<readonly [string, readonly string[]]> {
    const home = realpathSync(mkdtempSync('/tmp/l'));
    homes.push(home);
    return await shippedAsk(home, 'pages.read', { page });
}

// value: one call asked of the engine as it ships, composed in the home handed, as a face asks it: what it answered,
// or the code it was refused with, and the acts it lets a face make.
async function shippedAsk(
    home: string,
    call: string,
    input: Readonly<Record<string, string>>,
    mac = false,
): Promise<readonly [string, readonly string[]]> {
    const shipping = { cwd: home, executable: join(home, 'spwn-next'), home, kernel, mac: false };
    const made = anew(shipping);
    const core = await composing(
        mac ? { ...shipping, mac, cwd: '/' } : shipping,
        made,
        made.world,
        Promise.resolve([]),
    );
    if (core instanceof FailureError) {
        throw core;
    }
    const state = join(home, '.local', 'state', 'spwn-next');
    const told = await createSystem(kernel).opened(state, home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const folder = await told.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    const forget = await core.remember(folder, told.local.uid);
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
    },
    {
        kinds: [
            { files: [{ name: '@spwn/ubuntu-24.04', summary: 'Ubuntu' }], kind: 'image' },
            { files: [{ name: '@spwn/git', summary: 'Git' }], kind: 'plugin' },
        ],
        source: 'spwn',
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
    test('a Mac with no guests answers all levels and a named setting', async () => {
        // Given - the embedded store and no guests
        const home = realpathSync(mkdtempSync('/tmp/l'));
        homes.push(home);
        mkdirSync(join(home, '.local/share/spwn-next/vms'), { recursive: true, mode: 0o700 });
        const [named] = await shippedAsk(home, 'settings.levels', { name: 'timezone' }, true);
        const [all] = await shippedAsk(home, 'settings.levels', {}, true);

        // Then - both reads reach the built-in declaration
        expect(named).toContain('"name":"timezone"');
        expect(named).toContain('"machine":"This Mac"');
        expect(all).toContain('"name":"timezone"');
        expect(all).toContain('"machine":"This Mac"');
    });

    test('the Library is a page of the Machine space read in the document pattern, its files opened under it', () => {
        // Given - the Library's page as the program lists it
        const page = libraryPage;

        // When - what lists it is read
        const listed = [page.id, page.group, page.space, page.pattern, page.opens, page.acts];

        // Then - it opens the Machine tree under no title, opens a file under its name, and declares its one act
        expect(listed).toStrictEqual([
            'library',
            '',
            'machine',
            'document',
            true,
            ['library.copy', 'library.new', 'sources.add'],
        ]);
    });

    test('the Library is the tree of its files in the order the demo shelves them, the open one current (D6)', () => {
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

    test('the Library heads its page with New file and Add a source, as the demo does, each waiting for its sheet (D6)', () => {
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

    // invariant: the engine as it ships refuses a clone under the data of any channel of the program, the other
    // channel's included, where that channel checks out and cleans its copies.
    test("the engine as it ships refuses a clone under the other channel's data", async () => {
        // Given - a fresh home whose release channel's data holds a clone of the owner's, its origin over ssh
        const home = realpathSync(mkdtempSync('/tmp/l'));
        homes.push(home);
        const clone = join(home, '.local', 'share', 'spwn', 'kept', 'fleet');
        mkdirSync(join(clone, 'plugins'), { mode: 0o755, recursive: true });
        writeFileSync(join(clone, 'plugins', 'lint.yaml'), "kind: plugin\nsummary: 'Lint.'\n");
        for (const args of [
            ['init', '-q'],
            ['add', '-A'],
            ['-c', 'user.name=a', '-c', 'user.email=a@a', 'commit', '-q', '-m', 'one'],
            ['remote', 'add', 'origin', 'git@github.com:acme/fleet.git'],
        ]) {
            Bun.spawnSync(['git', '-C', clone, ...args], {
                env: { HOME: home, PATH: '/usr/bin:/bin' },
            });
        }
        chmodSync(clone, 0o755);
        chmodSync(join(clone, '.git'), 0o755);

        // When - the engine of this channel is asked to follow it
        const [said] = await shippedAsk(home, 'sources.add', { clone, name: 'fleet' });

        // Then - it is refused as no clone it may read
        expect(said).toBe('library.unreadable');
    });
});
