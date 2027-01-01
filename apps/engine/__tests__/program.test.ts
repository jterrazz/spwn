import { sources } from '@spwn/core/engine/engine';
import { background } from '@spwn/core/kernel/confirmation/context';
import { held } from '@spwn/core/kernel/failure/failure';
import { inProcess } from '@spwn/core/kernel/record/process';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { gitSearched, program } from '../program.ts';
import type { Beside } from '../program.ts';
import { cleared } from './support/ground.ts';
import { gitIn, laidOut, lay } from './support/laid.ts';

const context = background();
const decoder = new TextDecoder();
const commitOf = /^[0-9a-f]{40}$/u;

const creation = {
    damaged: [],
    lines: [{ at: '2026-12-03T09:00:00Z', call: 'machines.create', outcome: 'done' }],
};

afterEach(cleared);

async function refusal(asked: () => Promise<unknown>): Promise<string> {
    try {
        await asked();
        return '';
    } catch (error) {
        return held(error)?.mode.code ?? (error instanceof Error ? error.message : String(error));
    }
}

// value: what a refusal says, from the failure thrown down to its first cause, one line.
async function causes(asked: () => Promise<unknown>): Promise<string> {
    try {
        await asked();
        return '';
    } catch (error) {
        const said: string[] = [];
        for (let at: unknown = error; at instanceof Error; at = at.cause) {
            said.push(at.message);
        }
        return said.join(' <- ');
    }
}

async function journal(beside: Beside): Promise<unknown> {
    const handler = beside.calls.find((one) => one.meta().name === 'journal.show');
    return await handler?.invoke(context, '{}');
}

describe('program', () => {
    // invariant: git is searched for in `/usr/bin` alone, a folder root owns, on a Mac as on Linux.
    test('git is searched for in /usr/bin alone, on a Mac as on Linux', () => {
        // Given - the folders git is searched for in on each system
        const searched = [gitSearched('darwin'), gitSearched('linux')];

        // Then - each is /usr/bin, and nothing else
        expect(searched).toStrictEqual(['/usr/bin', '/usr/bin']);
    });

    test('the program adds beside the core the fourteen calls of the journal, the Library and its sources, and the store of the journal', async () => {
        // Given - the program composed over its folders, beside a memory held in this process
        const { grounds } = await laidOut();
        const composed = program(grounds);
        const beside: Beside = composed.beside({ shelf: inProcess() });

        // When - what it adds is read
        const names = beside.calls.map((handler) => handler.meta().name).toSorted();

        // Then - the two calls of the journal, the seven of the Library and the five of its sources, and the journal's store
        expect(names).toStrictEqual([
            'journal.kept',
            'journal.show',
            'library.change',
            'library.copy',
            'library.edit',
            'library.list',
            'library.new',
            'library.show',
            'library.validate',
            'sources.add',
            'sources.list',
            'sources.open',
            'sources.remove',
            'sources.update',
        ]);
        expect(composed.stores.map((store) => store.name)).toStrictEqual([
            'journal.lines',
            'journal.machines',
            'engine.operations',
        ]);
    });

    test('a line of the journal is kept only after the program receives its shelf', async () => {
        // Given - a stop ended before the program had its memory
        const { grounds } = await laidOut();
        const composed = program(grounds);
        await composed.keep(context, 'machines.stop', undefined);

        // When - the program receives its shelf and a creation ends
        const beside = composed.beside({ shelf: inProcess() });
        await composed.keep(context, 'machines.create', undefined);

        // Then - opening the journal shows the creation alone, never the earlier stop
        await expect(journal(beside)).resolves.toStrictEqual(creation);
    });

    test('a line of the journal is announced only once it can be read', async () => {
        // Given - a reader that opens the journal the moment it hears of a change
        const { grounds } = await laidOut();
        const composed = program(grounds);
        const notices: string[] = [];
        const views: Promise<unknown>[] = [];
        const beside: Beside = composed.beside({
            shelf: inProcess(),
            aged: (read) => {
                notices.push(read);
                views.push(journal(beside));
            },
        });

        // When - a creation ends
        await composed.keep(context, 'machines.create', undefined);

        // Then - one notification, and its reader already sees the finished creation
        expect(notices).toStrictEqual(['journal.show']);
        await expect(Promise.all(views)).resolves.toStrictEqual([creation]);
    });

    // invariant: the record of the shared sources the Library reads and writes is the engine's, on the shelf of the
    // memory: a source followed is written there, and one of that name at another address is refused as taken.
    test('the Library follows its sources in the record the engine keeps on the shelf of the memory', async () => {
        // Given - a shelf whose record already follows a source, and the Library composed over it
        const { grounds } = await laidOut();
        const shelf = inProcess();
        const record = sources(shelf);
        const commit = 'a'.repeat(40);
        await record.follow(context, {
            address: 'https://example.com/acme.git',
            commit,
            name: 'acme',
        });
        const beside = program(grounds).beside({ shelf });
        const asked = beside.calls.find((handler) => handler.meta().name === 'sources.list');

        // When - the sources are listed through the Library, and the record asked to follow the name elsewhere
        const listed = JSON.stringify(await asked?.invoke(context, '{}'));
        const taken = await refusal(async () => {
            await record.follow(context, {
                address: 'https://example.com/other.git',
                commit,
                name: 'acme',
            });
        });

        // Then - the Library lists the source the record holds, and the record refuses the name taken
        expect(listed).toContain('acme');
        expect(taken).toBe('a source of that name stands at another place');
    });

    // invariant: a copy of a shared source is read through the real door below its own folder: a link inside it, to a
    // file outside the copy, is refused and never read, while a file beside it is.
    test('a link inside a copy of a shared source is refused on the real door, and a file beside it is read', async () => {
        // Given - a copy laid by git at a commit the record holds, whose plugin `y` holds a link to a file outside it
        const { above, grounds } = await laidOut();
        const copy = join(grounds.data, 'sources/acme');
        lay(join(copy, 'plugins/x.yaml'), "kind: plugin\nsummary: 'X.'\n");
        lay(join(copy, 'plugins/y.yaml'), "kind: plugin\nsummary: 'Y.'\n");
        writeFileSync(join(above, 'secret'), 'not his to give\n');
        mkdirSync(join(copy, 'plugins/y'));
        symlinkSync(join(above, 'secret'), join(copy, 'plugins/y/leak'));
        mkdirSync(join(copy, 'plugins/z'));
        symlinkSync(join(above, 'secret'), join(copy, 'plugins/z.yaml'));
        gitIn(copy, 'init', '-q');
        gitIn(copy, 'add', '-A');
        gitIn(copy, 'commit', '-q', '-m', 'laid');
        const commit = gitIn(copy, 'rev-parse', 'HEAD');
        const shelf = inProcess();
        await sources(shelf).follow(context, {
            address: 'https://example.com/acme.git',
            commit,
            name: 'acme',
        });
        const beside = program(grounds).beside({ shelf });

        // When - the plugin beside the link is read, then a file that is one, and one that is a link
        const [raw, found] = await beside.plugin(context, '@acme/x');
        const leaked = await causes(async () => await beside.file(context, '@acme/y', 'leak'));
        const linked = await causes(async () => await beside.plugin(context, '@acme/z'));

        // Then - the plain plugin is read; the door refuses the link asked for, and a plugin that is a link
        expect([commitOf.test(commit), found, decoder.decode(raw)]).toStrictEqual([
            true,
            true,
            "kind: plugin\nsummary: 'X.'\n",
        ]);
        expect([
            leaked.startsWith('library.unreadable: '),
            leaked.includes('system.link'),
        ]).toStrictEqual([true, true]);
        expect([
            linked.startsWith('library.unreadable: '),
            linked.includes('plugins/z.yaml'),
        ]).toStrictEqual([true, true]);
    });

    // invariant: a file the store keeps for a plugin is read from the store the program carries, below the plugin's own
    // folder, as the bytes the file holds: a path the store does not carry is refused before the store is asked, and a
    // file it does not hold is none.
    test('a file the store keeps for a plugin is read as its bytes from the store the program carries, and a path the store does not carry is refused', async () => {
        // Given - a carried store whose plugin `p` keeps a file and a hidden one, and a file of `q`
        const encoder = new TextEncoder();
        const { grounds } = await laidOut(
            new Map([
                ['plugins/p.yaml', encoder.encode("kind: plugin\nsummary: 'P.'\n")],
                ['plugins/p/settings.json', encoder.encode('{"theme":"dark"}\n')],
                ['plugins/p/.hidden', encoder.encode('hidden\n')],
                ['plugins/q/settings.json', encoder.encode('{"theme":"light"}\n')],
            ]),
        );
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - each is read for the plugin, then paths that leave its folder, and a file it does not keep
        const bytes = await beside.file(context, 'p', 'settings.json');
        const refused = [];
        for (const from of ['.hidden', '../q/settings.json', '../../../secret', '/etc/passwd']) {
            refused.push(await refusal(async () => await beside.file(context, 'p', from)));
        }
        const none = await beside.file(context, 'p', 'gone.json');

        // Then - the file kept is its very bytes, each other path is refused, and a file it does not keep is none
        expect(decoder.decode(bytes)).toBe('{"theme":"dark"}\n');
        expect(refused).toStrictEqual([
            'it is no file the store carries',
            'it is no clean path inside the store',
            'it is no clean path inside the store',
            'it is no clean path inside the store',
        ]);
        expect(none).toBeUndefined();
    });

    // invariant: the brick names a plugin by its Library name, and the store the program carries is the source `spwn`:
    // a file of `@spwn/p` is read below `p`'s own folder, and a plugin of another source keeps no file of this store
    // (`@spwn/zed`'s files were looked for under `plugins/@spwn/zed/`).
    test("a file the store keeps for a plugin is read by the plugin's Library name, and none of the store for a plugin of another source", async () => {
        // Given - a carried store whose plugin `p` keeps a file
        const encoder = new TextEncoder();
        const { grounds } = await laidOut(
            new Map([
                ['plugins/p.yaml', encoder.encode("kind: plugin\nsummary: 'P.'\n")],
                ['plugins/p/settings.json', encoder.encode('{"theme":"dark"}\n')],
            ]),
        );
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - the file is read for `@spwn/p`, then for `p` of another source
        const bytes = await beside.file(context, '@spwn/p', 'settings.json');
        const other = await beside.file(context, '@fleet/p', 'settings.json');

        // Then - the store's own plugin reads its bytes, the other none
        expect([decoder.decode(bytes), other]).toStrictEqual(['{"theme":"dark"}\n', undefined]);
    });

    // invariant: a file a plugin of another source takes is read from the folder beside the plugin's file in that
    // source, at the commit the source's record holds, through the door: by its exact path alone, so a path that climbs
    // names no file and the plugin that takes it is refused before anything is consented to; a link is refused by its
    // name; a plugin of the store never falls through to a source; a copy that stands at another commit than its
    // record's is refused, and the commit the record then takes gives the bytes it holds.
    test('a file of a plugin of another source is read beside its file at the commit the record holds, and none by a path that climbs or the store', async () => {
        // Given - a copy whose `x` keeps config.toml, beside `w`'s file and a link in `y`; a store whose `x` keeps none
        const encoder = new TextEncoder();
        const { above, grounds } = await laidOut(
            new Map([['plugins/x.yaml', encoder.encode("kind: plugin\nsummary: 'X.'\n")]]),
        );
        const copy = join(grounds.data, 'sources/acme');
        lay(join(copy, 'plugins/x.yaml'), "kind: plugin\nsummary: 'X.'\n");
        lay(join(copy, 'plugins/x/config.toml'), 'answer = 1\n');
        lay(join(copy, 'plugins/w/secret.toml'), "not x's\n");
        lay(join(copy, 'plugins/y.yaml'), "kind: plugin\nsummary: 'Y.'\n");
        writeFileSync(join(above, 'secret'), 'not his to give\n');
        mkdirSync(join(copy, 'plugins/y'));
        symlinkSync(join(above, 'secret'), join(copy, 'plugins/y/config.toml'));
        gitIn(copy, 'init', '-q');
        gitIn(copy, 'add', '-A');
        gitIn(copy, 'commit', '-q', '-m', 'laid');
        const first = gitIn(copy, 'rev-parse', 'HEAD');
        const shelf = inProcess();
        const record = sources(shelf);
        await record.follow(context, {
            address: 'https://example.com/acme.git',
            commit: first,
            name: 'acme',
        });
        const beside = program(grounds).beside({ shelf });

        // When - each is read for its plugin, then config.toml once the record holds a commit that changed it
        const read = async (plugin: string, from: string): Promise<string | undefined> => {
            const bytes = await beside.file(context, plugin, from);
            return bytes === undefined ? undefined : decoder.decode(bytes);
        };
        const seen = [
            await read('@acme/x', 'config.toml'),
            await read('@acme/x', 'gone.toml'),
            await read('@acme/x', '../w/secret.toml'),
            await read('@acme/x', './config.toml'),
            await read('@spwn/x', 'config.toml'),
        ];
        lay(join(copy, 'plugins/x/config.toml'), 'answer = 2\n');
        gitIn(copy, 'commit', '-q', '-am', 'changed');
        const second = gitIn(copy, 'rev-parse', 'HEAD');
        const linked = await causes(async () => await read('@acme/y', 'config.toml'));
        const pinnedFirst = await causes(async () => await read('@acme/x', 'config.toml'));
        await record.follow(context, {
            address: 'https://example.com/acme.git',
            commit: second,
            name: 'acme',
        });
        const moved = await read('@acme/x', 'config.toml');

        // Then - only `x`'s own file at the record's commit is read; every other path and the store's none
        expect(seen).toStrictEqual(['answer = 1\n', undefined, undefined, undefined, undefined]);
        expect([linked, pinnedFirst].map((one) => one.split(':')[0])).toStrictEqual([
            'library.unreadable',
            'library.unreadable',
        ]);
        expect(moved).toBe('answer = 2\n');
    });

    // invariant: a plugin and a Machinefile of the owner's own Library are read as the one file of their entry, and a
    // name the Library does not hold, or that is no name, is no file.
    test('the readers of the Library hand a plugin and a Machinefile by their names, and none for a name it does not hold', async () => {
        // Given - a project whose Library holds a plugin and a Machinefile of the owner's
        const { grounds } = await laidOut();
        lay(join(grounds.project, 'plugins/tool.yaml'), "kind: plugin\nsummary: 'Tool.'\n");
        lay(join(grounds.project, 'machinefiles/dev.yaml'), "kind: machinefile\nsummary: 'Dev.'\n");
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - each is read, a name it does not hold, and one that is no name
        const plugin = await beside.plugin(context, 'tool');
        const machinefile = await beside.library(context, 'dev');
        const unheld = await beside.plugin(context, 'gone');
        const unnamed = await beside.library(context, '../dev');
        const names = await beside.plugins(context);

        // Then - each held file is read, the others are no file, and the plugins name `tool`
        expect([
            plugin[1],
            decoder.decode(plugin[0]),
            machinefile[1],
            decoder.decode(machinefile[0]),
            unheld[1],
            unnamed[1],
            names.includes('tool'),
        ]).toStrictEqual([
            true,
            "kind: plugin\nsummary: 'Tool.'\n",
            true,
            "kind: machinefile\nsummary: 'Dev.'\n",
            false,
            false,
            true,
        ]);
    });

    // invariant: an image of the Library is read by its name as a Machinefile is, from the one file of its folder
    // `images/`, and the program names every image the Library holds, so the images' brick lists and builds them.
    test('the readers of the Library hand an image by its name, and name every image it holds', async () => {
        // Given - a project whose Library holds an image of the owner's
        const { grounds } = await laidOut();
        const text =
            "kind: image\nsummary: 'Ubuntu.'\nfrom: ghcr.io/cirruslabs/ubuntu@sha256:2222\n";
        lay(join(grounds.project, 'images/ubuntu.yaml'), text);
        const beside = program(grounds).beside({ shelf: inProcess() });

        // When - it is read by its name, and the images are named
        const [raw, found] = await beside.library(context, 'ubuntu');
        const unread: Error[] = [];
        const names = await beside.images(context, (error) => {
            unread.push(error);
        });

        // Then - the image is read, and it is the one image named
        expect([found, decoder.decode(raw), names, unread]).toStrictEqual([
            true,
            text,
            ['ubuntu'],
            [],
        ]);
    });
});
