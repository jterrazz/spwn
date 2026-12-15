import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { composed } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import { source } from '../../../internal/application/source.ts';
import { confine, escalates } from '../__setup__/bench.ts';
import { Shelf } from '../__setup__/shelf.adapter.ts';
import { following, readers } from '../__setup__/store.ts';
import { rootOf } from '../__setup__/sudo.adapter.ts';
import { World } from '../__setup__/world.adapter.ts';

const context = background();
const encoder = new TextEncoder();

// value: a tool apt, Homebrew and uv can each install.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        uv: tool\n";

// value: a tool a script installs, seen by the file it makes.
const made =
    "kind: plugin\nsummary: 'A made tool.'\napp:\n    install:\n        script:\n            - run: 'make-it'\n              installed-if: { path: ~/.made }\n";

// value: a plugin that installs nothing: a check alone.
const watched =
    "kind: plugin\nsummary: 'A watch.'\nchecks:\n    - name: watched\n      summary: 'Whether it is watched.'\n      fix: 'Watch it.'\n";

const library = {
    beside: new Map([
        ['@fleet/tool', tool],
        ['@fleet/made', made],
        ['@fleet/watched', watched],
    ]),
    store: true,
};

// value: an Ubuntu of the world named dev that follows a file with the documents given, and the read of its apps.
function world(documents: Readonly<Record<string, string>> | undefined): {
    readonly dev: World;
    readonly shelf: Shelf;
    readonly read: () => ReturnType<ReturnType<typeof composed>['standing']>;
} {
    const shelf = new Shelf();
    const given: Given = {
        confine,
        declared: following(documents),
        escalates,
        ...readers(library),
        pack: async () => await Promise.resolve([new Uint8Array(), false] as const),
        root: rootOf,
        shelf,
    };
    const { part, standing } = composed(given);
    const dev = new World('dev', part, 'linux');
    return { dev, read: async () => await standing(context, dev), shelf };
}

// value: the record of an install of the tool on dev, by the way given, from the plugin as the text given says it.
function record(way: string, text: string, more: Readonly<Record<string, unknown>> = {}): string {
    return JSON.stringify({
        added: ['tool'],
        kind: 'install',
        machine: 'dev',
        names: ['tool'],
        plugin: '@fleet/tool',
        source: source(encoder.encode(text), []),
        way,
        ...more,
    });
}

describe('standing', () => {
    afterEach(settled);

    test('testAnAppTheFileNamesIsReadAgainstItsRecord: held, half installed, changed since, and kept by another manager than the file picks', async () => {
        // Given - an Ubuntu that holds uv and the tool, whose file names the tool, and four records of it in turn
        const records = [
            record('apt', tool, { versions: [{ name: 'tool', version: '1.0' }] }),
            record('apt', tool, { begun: true }),
            record('apt', `${tool}# edited\n`),
            record('apt', tool),
        ];
        const policies = ['{}', '{}', '{}', '{"prefer":["uv"]}'];

        // When - the apps of the machine are read against each
        const read = [];
        for (const [at, laid] of records.entries()) {
            const {
                dev,
                read: standings,
                shelf,
            } = world({
                managers: policies[at] ?? '{}',
                plugins: '["@fleet/tool"]',
            });
            dev.held.add('uv');
            dev.held.add('apt:tool');
            shelf.lay('@fleet/tool on dev', laid);
            read.push(await standings());
        }

        // Then - each says what the record holds, and what of it is no longer as the file asks
        const kept = { manager: 'apt', pkg: 'tool' };
        expect(read).toStrictEqual([
            [{ kept: { ...kept, version: '1.0' }, named: true, plugin: '@fleet/tool' }],
            [{ begun: true, kept, named: true, plugin: '@fleet/tool' }],
            [{ kept, named: true, plugin: '@fleet/tool', rewritten: true }],
            [{ kept, moves: 'uv', named: true, plugin: '@fleet/tool' }],
        ]);
    });

    test('testAnAppNoRecordHoldsIsSeenOrPicked: a script whose file is there is seen, an app not there names the manager the file picks, and a plugin with no app has no standing', async () => {
        // Given - an Ubuntu whose file names the tool, the made tool, whose file is there, and a check alone
        const { dev, read } = world({
            plugins: '["@fleet/tool","@fleet/made","@fleet/watched"]',
        });
        dev.held.add('path:~/.made');

        // When - its apps are read
        const standings = await read();

        // Then - the tool names apt, the made tool is seen, and the check alone is no app
        expect(standings).toStrictEqual([
            { named: true, picks: { manager: 'apt', pkg: 'tool' }, plugin: '@fleet/tool' },
            {
                named: true,
                picks: { manager: 'script', pkg: '' },
                plugin: '@fleet/made',
                seen: true,
            },
        ]);
    });

    test('testAnAppSpwnInstalledThatTheFileNoLongerNamesIsNotNamed: on a machine whose file names it no longer, and on one that follows no file', async () => {
        // Given - a record of the tool on a machine whose file names nothing, and on one that follows none
        const read = [];
        for (const documents of [{ plugins: '[]' }, undefined]) {
            const { read: standings, shelf } = world(documents);
            shelf.lay('@fleet/tool on dev', record('apt', tool));

            // When - its apps are read
            read.push(await standings());
        }

        // Then - the tool is listed as Spwn's, named by no file
        const extra = [
            { kept: { manager: 'apt', pkg: 'tool' }, named: false, plugin: '@fleet/tool' },
        ];
        expect(read).toStrictEqual([extra, extra]);
    });

    test('testReadingTheAppsChangesNothing: no step runs and no record is written', async () => {
        // Given - an Ubuntu whose file names the tool, not installed
        const { dev, read, shelf } = world({ plugins: '["@fleet/tool"]' });
        const before = [...dev.held].toSorted();

        // When - its apps are read
        await read();

        // Then - the machine holds what it held, no manager installed anything, and no record was written
        const acted = dev.ran.filter((words) => /install|remove|upgrade|sudo/u.test(words));
        const rows = await shelf.rows(context);
        const written = [...rows.keys()];
        expect([[...dev.held].toSorted(), acted, written]).toStrictEqual([before, [], []]);
    });
});
