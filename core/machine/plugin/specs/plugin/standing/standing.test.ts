import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { composed } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import { source } from '../../../internal/application/source.ts';
import { confine, escalates } from '../__setup__/bench.ts';
import { plannedByKey } from '../__setup__/keyed.ts';
import { Shelf } from '../__setup__/shelf.adapter.ts';
import { following, readers } from '../__setup__/store.ts';
import { rootOf } from '../__setup__/sudo.adapter.ts';
import { World } from '../__setup__/world.adapter.ts';
import type { System } from '../__setup__/world.adapter.ts';

const context = background();
const encoder = new TextEncoder();

// value: a tool apt, Homebrew and uv can each install.
const tool =
    "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        uv: tool\n";

// value: a tool Bun can install too.
const global =
    "kind: plugin\nsummary: 'A global tool.'\napp:\n    install:\n        apt: [tool]\n        brew: tool\n        bun: tool\n        uv: tool\n";

// value: Node, which apt and mise install.
const node =
    "kind: plugin\nsummary: 'Node.'\napp:\n    install:\n        apt: [nodejs]\n        mise: node\n";

// value: a tool a script installs, seen by the file it makes.
const made =
    "kind: plugin\nsummary: 'A made tool.'\napp:\n    install:\n        script:\n            - run: 'make-it'\n              installed-if: { path: ~/.made }\n";

// value: a plugin that installs nothing: a check alone.
const watched =
    "kind: plugin\nsummary: 'A watch.'\nchecks:\n    - name: watched\n      summary: 'Whether it is watched.'\n      fix: 'Watch it.'\n";

const library = {
    beside: new Map([
        ['@fleet/tool', tool],
        ['@fleet/global', global],
        ['@fleet/node', node],
        ['@fleet/made', made],
        ['@fleet/watched', watched],
    ]),
    store: true,
};

// value: a machine of the world named dev, an Ubuntu unless said, that follows a file with the documents given, and
// the read of its apps.
function world(
    documents: Readonly<Record<string, string>> | undefined,
    os: System = 'linux',
): {
    readonly dev: World & {
        readonly part: ReturnType<typeof composed>['part'];
        readonly shelf: Shelf;
    };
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
    const dev = Object.assign(new World('dev', part, os), { part, shelf });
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

    // invariant: an app recorded at a version its manager no longer names is behind: the standing carries the version
    // the manager names now (`latest`), read from the lists the machine already holds, never refreshed, and the
    // overview says it outdated.
    test('an app recorded at an older version than its manager names now is behind, read from the lists already there', async () => {
        // Given - an Ubuntu whose file names the tool, recorded by apt at 0.9, apt naming 1.0
        const { dev, read, shelf } = world({ plugins: '["@fleet/tool"]' });
        dev.held.add('uv');
        dev.held.add('apt:tool');
        shelf.lay(
            '@fleet/tool on dev',
            record('apt', tool, { versions: [{ name: 'tool', version: '0.9' }] }),
        );

        // When - its apps are read
        const standings = await read();

        // Then - kept at 0.9, latest 1.0, and apt's lists never refreshed
        expect(standings).toStrictEqual([
            {
                kept: { manager: 'apt', pkg: 'tool', version: '0.9' },
                latest: '1.0',
                named: true,
                plugin: '@fleet/tool',
            },
        ]);
        expect(dev.ran.some((line) => line.includes('update'))).toBe(false);
    });

    // invariant: the newest versions of the recorded apps are read in one read per manager, never one per app; a read
    // that fails whole, as one of a name apt no longer holds does, is asked again name by name, so every other app
    // still says how far behind it is.
    test('the apps a manager holds are read in one read of them all, and name by name once that read fails', async () => {
        // Given - an Ubuntu whose file names the tool and Node, both recorded by apt at 0.9, apt naming 1.0 and 1.1
        const reads: (readonly string[])[] = [];
        const listed: (readonly (string | undefined)[])[][] = [];
        for (const gone of [false, true]) {
            const { dev, read, shelf } = world({ plugins: '["@fleet/tool","@fleet/node"]' });
            dev.held.add('apt:tool');
            dev.held.add('apt:nodejs');
            dev.archive.set('nodejs', '1.1');
            if (gone) {
                dev.unknown.add('tool');
                dev.fails.add('apt-cache show --no-all-versions tool');
            }
            shelf.lay(
                '@fleet/tool on dev',
                record('apt', tool, { versions: [{ name: 'tool', version: '0.9' }] }),
            );
            shelf.lay(
                '@fleet/node on dev',
                record('apt', node, {
                    added: ['nodejs'],
                    names: ['nodejs'],
                    plugin: '@fleet/node',
                    versions: [{ name: 'nodejs', version: '0.9' }],
                }),
            );

            // When - its apps are read
            const apps = await read();
            listed.push(apps.map((one) => [one.plugin, one.latest]));
            reads.push(dev.ran.filter((line) => line.startsWith('apt-cache')));
        }

        // Then - one read of both names; once it fails, each name alone, and Node still says 1.1
        expect(listed).toStrictEqual([
            [
                ['@fleet/tool', '1.0'],
                ['@fleet/node', '1.1'],
            ],
            [
                ['@fleet/tool', undefined],
                ['@fleet/node', '1.1'],
            ],
        ]);
        expect(reads).toStrictEqual([
            ['apt-cache show --no-all-versions nodejs tool'],
            [
                'apt-cache show --no-all-versions nodejs tool',
                'apt-cache show --no-all-versions nodejs',
                'apt-cache show --no-all-versions tool',
            ],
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

    // invariant: an app no record holds is read as its plan reads it (round 1 of the independent read): what the
    // manager its method names holds, by its own list, its globals or the owner's own pin, is seen on the machine, and
    // one another manager than the file picks holds says which the file picks (`moves`), kept where it is (decided
    // question 8).
    test.each<
        readonly [
            string,
            {
                readonly os: System;
                readonly holds: readonly string[];
                readonly documents: Readonly<Record<string, string>>;
                readonly standing: Readonly<Record<string, unknown>>;
            },
        ]
    >([
        [
            'a formula installed by hand, Homebrew picked',
            {
                documents: { plugins: '["@fleet/global"]' },
                holds: ['brew', 'formula:tool'],
                os: 'bare macos',
                standing: { picks: { manager: 'brew', pkg: 'tool' }, seen: true },
            },
        ],
        [
            'a formula installed by hand, the file preferring Bun',
            {
                documents: { managers: '{"prefer":["bun"]}', plugins: '["@fleet/global"]' },
                holds: ['brew', 'bun', 'formula:tool'],
                os: 'bare macos',
                standing: { moves: 'bun', picks: { manager: 'brew', pkg: 'tool' }, seen: true },
            },
        ],
        [
            'a package installed by hand with apt',
            {
                documents: { plugins: '["@fleet/global"]' },
                holds: ['apt:tool'],
                os: 'linux',
                standing: { picks: { manager: 'apt', pkg: 'tool' }, seen: true },
            },
        ],
        [
            "a tool in Bun's globals, the file preferring Bun",
            {
                documents: { managers: '{"prefer":["bun"]}', plugins: '["@fleet/global"]' },
                holds: ['bun', 'bun:tool@1.0.0'],
                os: 'linux',
                standing: { picks: { manager: 'bun', pkg: 'tool' }, seen: true },
            },
        ],
        [
            "a tool in uv's tools, the file preferring nothing",
            {
                documents: { plugins: '["@fleet/global"]' },
                holds: ['uv', 'uv:tool'],
                os: 'linux',
                standing: { moves: 'apt', picks: { manager: 'uv', pkg: 'tool' }, seen: true },
            },
        ],
        [
            "a tool of mise the owner's own file pins",
            {
                documents: { plugins: '[{"name":"@fleet/node","via":"mise","version":"22"}]' },
                holds: ['mise', 'mise-his:node@24.22.2'],
                os: 'linux',
                standing: { picks: { manager: 'mise', pkg: 'node@22' }, seen: true },
            },
        ],
    ])('testAnAppAManagerHoldsWithNoRecordIsSeen: %s', async (_does, row) => {
        // Given - a machine that holds the app by its manager alone, with no record of Spwn's, and a file that names it
        const { dev, read } = world(row.documents, row.os);
        for (const one of row.holds) {
            dev.held.add(one);
        }

        // When - its apps are read
        const standings = await read();

        // Then - the app is seen, held by that manager, and never read as one to install
        const plugin =
            row.documents.plugins?.includes('node') === true ? '@fleet/node' : '@fleet/global';
        expect(standings).toStrictEqual([{ named: true, plugin, ...row.standing }]);
    });

    // invariant: a file whose plan holds no step names no app that is absent: an app is absent only when no record
    // keeps it and nothing sees it, and each app its plan plans no step for is kept or seen. The overview's row is
    // judged from these alone (`rowOf`: `absent` is a begun record, or neither `kept` nor `seen`).
    test.each<readonly [string, readonly string[], Readonly<Record<string, string>>]>([
        [
            "Bun's globals",
            ['bun', 'bun:tool@1.0.0'],
            { managers: '{"prefer":["bun"]}', plugins: '["@fleet/global"]' },
        ],
        ["uv's tools", ['uv', 'uv:tool'], { plugins: '["@fleet/global"]' }],
        [
            "the owner's own pin of mise",
            ['mise', 'mise-his:node@24.22.2'],
            { plugins: '[{"name":"@fleet/node","via":"mise","version":"22"}]' },
        ],
        ['a script whose file is there', ['path:~/.made'], { plugins: '["@fleet/made"]' }],
    ])(
        'testAFileWhosePlanHoldsNoStepNamesNoAbsentApp: held by %s',
        async (_by, holds, documents) => {
            // Given - an Ubuntu that holds the app with no record of Spwn's, and a file that names it
            const { dev, read } = world(documents);
            for (const one of holds) {
                dev.held.add(one);
            }

            // When - the file is planned, and the apps of the machine are read
            const steps = await plannedByKey(dev, documents);
            const standings = await read();

            // Then - the plan holds no step, and no app is one neither kept nor seen
            const absent = standings.filter((one) => one.kept === undefined && one.seen !== true);
            expect([steps, standings.length, absent]).toStrictEqual([[], 1, []]);
        },
    );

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
