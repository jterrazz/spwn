import { settled } from '@spwn/test/double';

import { installing } from '../../../__tests__/plugin/asked.ts';
import { plannedByKey } from '../../../__tests__/plugin/keyed.ts';
import {
    context,
    record,
    token,
    tool,
    world,
} from '../../../__tests__/plugin/standing/standing.ts';
import type { System } from '../../../__tests__/plugin/world.adapter.ts';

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

    test('an app a script of one line made is kept by its number of lines, never by the words of the script', async () => {
        // Given - a record whose script hands an invented token, on a machine whose file names nothing
        const { read, shelf } = world({ plugins: '[]' });
        const names = [`send-it --header "Authorization: Bearer ${token}"`];
        shelf.lay('@fleet/tool on dev', record('script', tool, { added: names, names }));

        // When - its apps are read
        const standings = await read();

        // Then - the script is said by its lines
        expect(standings).toStrictEqual([
            {
                kept: { manager: 'script', pkg: 'a script of 1 line' },
                named: false,
                plugin: '@fleet/tool',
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

    // invariant: a manager that is not on the machine holds nothing, which the shell says of its program; one that is
    // there and cannot list what it holds refuses the read, as it does a plan.
    test.each([
        ['uv', '@fleet/global', 'tool'],
        ['bun', '@fleet/global', 'tool'],
        ['mise', '@fleet/node', 'node'],
    ])(
        'an app of a fresh machine that waits for %s is read as one to install',
        async (manager, plugin, pkg) => {
            // Given - a fresh Ubuntu whose file pins an app to a manager another plugin of the file brings
            const pinned = { name: plugin, via: manager };
            const { read } = world({ plugins: JSON.stringify([`@spwn/${manager}`, pinned]) });

            // When - its apps are read
            const standings = await read();

            // Then - the app names that manager, and nothing says it is there
            expect(standings.find((one) => one.plugin === plugin)).toStrictEqual({
                named: true,
                picks: { manager, pkg },
                plugin,
            });
        },
    );

    test('a manager that is there and cannot list what it holds refuses the read of the apps', async () => {
        // Given - an Ubuntu that holds Bun, whose list fails
        const { dev, read } = world({
            managers: '{"prefer":["bun"]}',
            plugins: '["@fleet/global"]',
        });
        dev.held.add('bun');
        dev.listExit = 1;

        // Then - the read is refused
        const told = await read()
            .then(() => '')
            .catch(String);
        expect(told).toContain('cannot read package inventory with bun');
    });

    // invariant: only the shell's own word says a manager is not there: one it finds whose every run ends as a program not
    // found does, and one the shell could not be asked of, each refuse the read.
    test.each([
        ['uv', '@fleet/global'],
        ['bun', '@fleet/global'],
        ['mise', '@fleet/node'],
    ])(
        'a machine that does not say it lacks %s refuses the read of the apps',
        async (manager, plugin) => {
            // Given - one whose shell finds the program, which answers nothing, and one whose shell cannot look for it
            const told = [];
            for (const found of [true, false]) {
                const { dev, read } = world({
                    plugins: JSON.stringify([`@spwn/${manager}`, { name: plugin, via: manager }]),
                });
                (found ? dev.held : dev.fails).add(
                    found ? `command:${manager}` : '/bin/sh -c command -v',
                );
                told.push(
                    await read()
                        .then(() => '')
                        .catch(String),
                );
            }

            // Then - both say which list could not be read
            const refusal = `cannot read package inventory with ${manager}`;
            expect(told.map((one) => one.includes(refusal))).toStrictEqual([true, true]);
        },
    );

    test.each(['uv', 'bun', 'mise'])(
        'a record of %s stands once it is taken off the machine by hand, and the apps say it is gone',
        async (manager) => {
            // Given - an Ubuntu Spwn installed the manager on
            const plugin = `@spwn/${manager}`;
            const { dev, read } = world({ plugins: JSON.stringify([plugin]) });
            await dev.command(...installing(plugin));
            const its = (one: { readonly plugin: string }) => one.plugin === plugin;
            const before = await read();
            const there = before.find(its);

            // When - a person takes it off, and the apps are read again
            dev.held.delete(manager);
            const after = await read();
            const away = after.find(its);

            // Then - the record is told in both, and only the second says its manager is gone
            expect(there).toMatchObject({ kept: { manager: 'script' }, plugin });
            expect(away?.kept).toStrictEqual(there?.kept);
            expect([there?.gone, away?.gone]).toStrictEqual([undefined, true]);
        },
    );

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
