import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import {
    existsSync,
    lstatSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { unreached } from '../../../__tests__/library/clones.adapter.ts';
import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import { errExists, errNoFile, errNoFolder } from '../../../contract/ports.ts';
import type { Folder, Git, Kept, Record } from '../../../contract/ports.ts';

const context = background();

// value: a door over a real folder, as the system brick's is for the Library: a link is refused and never followed.
function door(root: string): Folder {
    const at = (name: string): string => join(root, name);
    return {
        create: async (_context, name, data) => {
            writeFileSync(at(name), data, { flag: 'wx' });
            await Promise.resolve();
        },
        createEntry: async (_context, { beside, files, folder }) => {
            if (existsSync(at(folder)) || (beside !== undefined && existsSync(at(beside.name)))) {
                throw errExists;
            }
            for (const [name, data] of files) {
                mkdirSync(dirname(at(`${folder}/${name}`)), { recursive: true });
                writeFileSync(at(`${folder}/${name}`), data, { flag: 'wx' });
            }
            if (beside !== undefined) {
                writeFileSync(at(beside.name), beside.data, { flag: 'wx' });
            }
            await Promise.resolve();
        },
        list: async (_context, folder) => {
            if (!existsSync(at(folder)) || !lstatSync(at(folder)).isDirectory()) {
                throw errNoFolder;
            }
            return await Promise.resolve(readdirSync(at(folder)).toSorted());
        },
        read: async (_context, name) => {
            const held = lstatSync(at(name), { throwIfNoEntry: false });
            if (held === undefined) {
                throw errNoFile;
            }
            if (held.isSymbolicLink()) {
                throw new Error(`${name}: refused: a link`);
            }
            if (!held.isFile()) {
                throw new Error(`${name}: refused: not a file`);
            }
            const bytes = readFileSync(at(name));
            return await Promise.resolve(new Uint8Array(bytes));
        },
    };
}

// value: a record that follows no source.
const none: Record = {
    follow: async () => {
        await Promise.resolve();
    },
    forget: async () => {
        await Promise.resolve();
    },
    get: async (): Promise<readonly [Kept, boolean]> =>
        await Promise.resolve([{ address: '', commit: '', folder: '', name: '' }, false]),
    list: async () => await Promise.resolve([]),
};

// value: git, which no read of the Library asks.
const unasked: Git = {
    changed: async () => await Promise.reject(new Error('git is asked')),
    checkout: async () => {
        await Promise.reject(new Error('git is asked'));
    },
    clone: async () => {
        await Promise.reject(new Error('git is asked'));
    },
    fetch: async () => await Promise.reject(new Error('git is asked')),
    head: async () => await Promise.reject(new Error('git is asked')),
    status: async () => await Promise.reject(new Error('git is asked')),
};

// value: the Library over a real project folder.
function given(root: string): Given {
    return {
        clone: unreached,
        copies: { at: join(root, '.copies'), open: async () => await Promise.reject(errNoFolder) },
        git: unasked,
        open: async (path) => await Promise.resolve(door(path)),
        project: door(root),
        root,
        shipped: new Mapped(),
        sources: none,
    };
}

// value: a program file that, were it ever run, would leave a file beside it saying so.
function program(marker: string): string {
    return `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(marker)}, 'ran');\n`;
}

// value: a script that, were it ever run, would leave the same file.
function script(marker: string): string {
    return `#!/bin/sh\necho ran > ${marker}\n`;
}

// value: a project under a folder: a plugin whose folder carries a program, a script and a folder, and one whose folder
// holds a link to a file beside the project.
function laid(above: string, marker: string): string {
    const root = join(above, 'project');
    mkdirSync(join(root, 'plugins/x/bin'), { recursive: true });
    mkdirSync(join(root, 'plugins/y'), { recursive: true });
    writeFileSync(join(root, 'plugins/x.yaml'), 'kind: plugin\nsummary: X.\n');
    writeFileSync(join(root, 'plugins/x/effect.ts'), program(marker));
    writeFileSync(join(root, 'plugins/x/bin/run.sh'), script(marker), { mode: 0o755 });
    writeFileSync(join(root, 'plugins/y.yaml'), 'kind: plugin\nsummary: Y.\n');
    writeFileSync(join(above, 'secret'), 'not his to give\n');
    symlinkSync(join(above, 'secret'), join(root, 'plugins/y/leak'));
    return root;
}

describe('entry', () => {
    // invariant: a copy is the whole entry, in either form of a plugin, and one that cannot be read whole copies nothing.
    test('a copy brings every file of the entry under its new name, and a link among them copies nothing', async () => {
        // Given - a plugin with a folder beside it, one written as its folder, and one whose folder holds a link
        const above = mkdtempSync(join(tmpdir(), 'library-copy-'));
        try {
            const root = laid(above, join(above, 'ran'));
            mkdirSync(join(root, 'plugins/inside/scripts'), { recursive: true });
            writeFileSync(join(root, 'plugins/inside/plugin.yaml'), 'kind: plugin\nsummary: In.\n');
            writeFileSync(join(root, 'plugins/inside/scripts/install.sh'), 'true\n');
            const library = compose(given(root));
            const asked = new Program({ calls: library.calls, name: 'spwn' });

            // When - each is copied, and one onto a name whose folder already stands
            const exits = [];
            for (const [from, to] of [
                ['x', 'mine'],
                ['inside', 'other'],
                ['y', 'leaked'],
                ['x', 'other'],
            ] as const) {
                const [exit] = await asked.told(context, ['library', 'copy', from, to]);
                exits.push(exit);
            }
            const mine = await library.files(context, 'mine');
            const other = await library.files(context, 'other');

            // Then - both copies hold their companions, and neither refusal left a file
            expect(exits).toStrictEqual([0, 0, 1, 2]);
            expect([...mine.keys()]).toStrictEqual([
                'plugins/mine.yaml',
                'plugins/mine/bin/run.sh',
                'plugins/mine/effect.ts',
            ]);
            expect([...other.keys()]).toStrictEqual([
                'plugins/other/plugin.yaml',
                'plugins/other/scripts/install.sh',
            ]);
            expect(readdirSync(join(root, 'plugins')).toSorted()).toStrictEqual(
                ['inside', 'mine', 'mine.yaml', 'other', 'x', 'x.yaml', 'y', 'y.yaml'].toSorted(),
            );
        } finally {
            rmSync(above, { force: true, recursive: true });
        }
    });

    test('six readers share the shipped index across kinds and see changes in the project', async () => {
        // Given - two shipped kinds and an initially empty project
        const root = mkdtempSync(join(tmpdir(), 'entries-'));
        const tree = new Mapped({
            'plugins/lint.yaml': 'kind: plugin\nsummary: Lint.\n',
            'images/base.yaml': 'kind: image\nsummary: Base.\n',
        });
        let roots = 0;
        const library = compose({
            ...given(root),
            shipped: {
                read: tree.read,
                stat: tree.stat,
                list: async (ctx, folder) => {
                    if (folder === '.') {
                        roots += 1;
                    }
                    return await tree.list(ctx, folder);
                },
            },
        });
        try {
            const kinds = ['image', 'plugin', 'image', 'plugin', 'image', 'plugin'];
            const names = await Promise.all(
                kinds.map(async (kind) => await library.names(context, kind)),
            );
            mkdirSync(join(root, 'images'));
            writeFileSync(join(root, 'images/new.yaml'), 'kind: image\nsummary: New.\n');

            const updated = await library.names(context, 'image');

            // Then - only the immutable store is reused
            expect(names).toStrictEqual(
                kinds.map((kind) => [kind === 'image' ? '@spwn/base' : '@spwn/lint']),
            );
            expect(updated).toStrictEqual(['new', '@spwn/base']);
            expect(roots).toBe(1);
        } finally {
            rmSync(root, { force: true, recursive: true });
        }
    });

    // invariant: an entry is read whole, its file and the folder beside it, each file as its bytes through the door, and
    // a link among them fails the whole read; nothing of an entry ever runs, whatever it holds (row 309 of the Machine
    // cut: the read of an entry whole, and the refusal of a link, proved on a kind the Library keeps).
    test('an entry is read whole as its file and its folder, as bytes that never run, and a link among them fails the whole read', async () => {
        // Given - a plugin whose folder carries a program, a script and a folder, and one whose folder holds a link
        const above = mkdtempSync(join(tmpdir(), 'library-entry-'));
        const marker = join(above, 'ran');
        try {
            const library = compose(given(laid(above, marker)));
            const asked = new Program({ calls: library.calls, name: 'spwn' });

            // When - the entry is read whole, the link's entry too, and every read of the Library is asked of both
            const entry = await library.files(context, 'x');
            const linked = await library
                .files(context, 'y')
                .then(() => 'read')
                .catch(String);
            const exits = [];
            for (const args of [
                ['library', 'list'],
                ['library', 'show', 'x'],
                ['library', 'validate'],
                ['library', 'edit', 'x'],
            ]) {
                const [exit] = await asked.told(context, args);
                exits.push(exit);
            }

            // Then - the entry is its three files as they are written, the link fails its entry whole, and nothing ran
            const decoder = new TextDecoder();
            expect([
                [...entry].map(([path, bytes]) => [path, decoder.decode(bytes)]),
                linked,
                exits,
                existsSync(marker),
            ]).toStrictEqual([
                [
                    ['plugins/x.yaml', 'kind: plugin\nsummary: X.\n'],
                    ['plugins/x/bin/run.sh', script(marker)],
                    ['plugins/x/effect.ts', program(marker)],
                ],
                'FailureError: library.unreadable: y: plugins/y/leak: refused: a link',
                [0, 0, 0, 0],
                false,
            ]);
        } finally {
            rmSync(above, { force: true, recursive: true });
        }
    });

    test('a file of a shared source is answered with its commit and where the source comes from', async () => {
        // Given - a source kept in the record, whose copy stands at its commit
        const root = mkdtempSync(join(tmpdir(), 'spwn-origin-'));
        const commit = 'a'.repeat(40);
        const kept = { address: 'https://git.test/studio.git', commit, folder: '', name: 'studio' };
        const answers = [];
        for (const folder of ['', 'fleet']) {
            const at = join(root, '.copies', 'studio', folder, 'plugins');
            mkdirSync(at, { recursive: true });
            writeFileSync(join(at, 'lint.yaml'), 'kind: plugin\nsummary: Lint.\n');
            const library = compose({
                ...given(root),
                copies: {
                    at: join(root, '.copies'),
                    open: async (path) => await Promise.resolve(door(path)),
                },
                git: {
                    ...unasked,
                    head: async () => await Promise.resolve(commit),
                    status: async () => await Promise.resolve([]),
                },
                sources: {
                    ...none,
                    get: async () => await Promise.resolve([{ ...kept, folder }, true] as const),
                },
            });
            const [, ...pinned] = await library.pinned(context, '@studio/lint');
            answers.push(pinned);
        }
        rmSync(root, { force: true, recursive: true });

        // Then - another address or another folder of it is another origin
        expect(answers).toStrictEqual([
            [commit, 'https://git.test/studio.git'],
            [commit, 'https://git.test/studio.git fleet'],
        ]);
    });
});
