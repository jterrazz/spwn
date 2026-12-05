import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    aMac,
    archiveRead,
    archived,
    bench,
    bunned,
    cask,
    confine,
    inArchive,
    inLists,
    installing,
    pointed,
    recordOf,
    simulates,
    updating,
} from '../__setup__/bench.ts';

const context = background();

// value: how many times a machine of the proofs asked apt-cache for one name, from the archive a plan reads or from
// its own lists.
function asks(ran: readonly string[], name: string): number {
    return ran.filter(
        (line) =>
            line === `apt-cache show --no-all-versions ${name}` ||
            line === `apt-cache ${pointed.join(' ')} show --no-all-versions ${name}`,
    ).length;
}

// value: how many times a machine of the proofs asked apt-cache for one name from its own lists.
function asksLists(ran: readonly string[], name: string): number {
    return ran.filter((line) => line === `apt-cache show --no-all-versions ${name}`).length;
}

// value: what the machine ran of a plan's read of apt's archive, and of apt itself, in their order.
function archiveRan(ran: readonly string[]): readonly string[] {
    return ran.filter(
        (line) =>
            line === archiveRead.made ||
            line === archiveRead.room ||
            line === archiveRead.removed ||
            line.startsWith('apt-get '),
    );
}

const names = ['tool', 'tool-data', 'git'];

describe('pinned', () => {
    afterEach(settled);

    test('a root step of apt installs each package at the very version the plan showed, never what the lists hold when it runs', async () => {
        // Given - dev, whose archive holds tool, its data and git at 1.0
        const { dev, root } = bench();

        // When - tool is installed on the owner's word
        const [exit] = await dev.command(...installing('tool'));

        // Then - root was asked for each package at the version the plan named it at
        expect([exit, root.asked]).toStrictEqual([
            0,
            [
                [
                    'apt-get update -qq',
                    'apt-get install -y -qq tool=1.0',
                    'apt-get install -y -qq tool-data=1.0',
                    'apt-get install -y -qq git=1.0',
                ],
            ],
        ]);
    });

    test('a Bun step installs the package at the very version the plan showed', async () => {
        // Given - a Mac whose registry holds tool at 3.1.0
        const mac = bunned('{"name":"tool","version":"3.1.0"}\n', 0);

        // When - the plugin is installed on the owner's word
        const [exit] = await mac.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'bunned',
            '--confirm',
            'bunned',
        );

        // Then - Bun was asked for tool at 3.1.0, never for tool at whatever it holds then
        expect([
            exit,
            mac.ran.includes('bun add -g tool@3.1.0'),
            mac.ran.includes('bun add -g tool'),
        ]).toStrictEqual([0, true, false]);
    });

    test('an update names each package at the version apt answers, and its root step upgrades to that very version', async () => {
        // Given - tool installed
        const { dev, root } = bench();
        await dev.command(...installing('tool'));

        // When - it is updated
        const [exit, answered] = await dev.command(...updating('tool'));

        // Then - each step says the package at its version, and root was asked for that version alone
        expect([
            exit,
            [...answered.matchAll(/"does":"(?<does>[^"]*)"/gu)]
                .map((one) => one.groups?.does)
                .slice(1),
            root.asked.at(-1),
        ]).toStrictEqual([
            0,
            [
                'update tool (1.0) with apt for tool',
                'update tool-data (1.0) with apt for tool',
                'update git (1.0) with apt for tool',
            ],
            [
                'apt-get update -qq',
                'apt-get install -y -qq --only-upgrade tool=1.0',
                'apt-get install -y -qq --only-upgrade tool-data=1.0',
                'apt-get install -y -qq --only-upgrade git=1.0',
            ],
        ]);
    });

    test('an update named by no plugin, as its usage writes it, updates every plugin the machine holds', async () => {
        // Given - tool installed
        const { dev, root } = bench();
        await dev.command(...installing('tool'));

        // When - the update is asked bare
        const [exit] = await dev.command(...updating());

        // Then - tool was updated, as when named
        expect([exit, root.asked.at(-1)?.[1]]).toStrictEqual([
            0,
            'apt-get install -y -qq --only-upgrade tool=1.0',
        ]);
    });

    test('an install asks each manager again for every name it planned before its first record is written', async () => {
        // Given - dev, and what apt-cache was asked at the first write of a record
        const { dev, shelf } = bench();
        let atFirstWrite: readonly number[] | undefined;
        shelf.putting = () => {
            atFirstWrite ??= names.map((name) => asks(dev.ran, name));
        };

        // When - tool is installed on the owner's word
        const [exit] = await dev.command(...installing('tool'));

        // Then - each name was asked twice, at the plan and again, before anything was recorded
        expect([exit, atFirstWrite]).toStrictEqual([0, [2, 2, 2]]);
    });

    test('an update asks apt again for every name its record holds once its lists are refreshed, before an upgrade runs', async () => {
        // Given - tool installed, then apt's lists moved tool-data to 2.0 when they are refreshed for the update
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        root.ran.splice(0);
        root.refreshing = () => {
            dev.answer(
                'Package: tool-data\nVersion: 2.0\n',
                0,
                'apt-cache',
                'show',
                '--no-all-versions',
                'tool-data',
            );
        };

        // When - it is updated
        const told = await dev.command(...updating('tool'));

        // Then - refused by name after the refresh, and no upgrade ran
        expect([told, root.ran]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: tool: apt holds "tool-data" at 2.0, not at the 1.0 the plan showed',
            ],
            ['apt-get update -qq'],
        ]);
    });

    test('a move asks its manager again once the old copy is removed: a version changed meanwhile refuses the new install after the refresh of the lists, before it is recorded or apt installs it', async () => {
        // Given - tool installed, then apt's lists refreshed while root is asked for the removal of the move
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        root.ran.splice(0);
        root.authorizing = () => {
            dev.answer(
                'Package: tool\nVersion: 9.9\n',
                0,
                'apt-cache',
                'show',
                '--no-all-versions',
                'tool',
            );
        };

        // When - it is moved to apt
        const told = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const record = await recordOf(shelf, context, 'tool');

        // Then - refused by name: the old copy went, the lists were refreshed, nothing of the new install was recorded or run
        expect([told, root.ran, record]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: tool: apt holds "tool" at 9.9, not at the 1.0 the plan showed',
            ],
            ['apt-get remove -y -qq tool', 'apt-get update -qq'],
            undefined,
        ]);
    });

    test('an apt plugin refreshes the lists of apt as the first step of its plan, under the plan one authorization, then asks apt again for each version it shows', async () => {
        // Given - dev, and how many times apt-cache was asked for each name when the lists are refreshed
        const { dev, root } = bench();
        let atRefresh: readonly number[] | undefined;
        root.refreshing = () => {
            atRefresh ??= names.map((name) => asks(dev.ran, name));
        };

        // When - tool is installed on the owner's word
        const [exit, answered] = await dev.command(...installing('tool'));

        // Then - root was asked once, the refresh first; apt was asked once before it and once after
        expect([
            exit,
            root.asked,
            root.ran[0],
            atRefresh,
            names.map((name) => asks(dev.ran, name)),
            answered.includes('"does":"refresh the lists of apt: each version shown below'),
        ]).toStrictEqual([
            0,
            [
                [
                    'apt-get update -qq',
                    'apt-get install -y -qq tool=1.0',
                    'apt-get install -y -qq tool-data=1.0',
                    'apt-get install -y -qq git=1.0',
                ],
            ],
            'apt-get update -qq',
            [1, 1, 1],
            [2, 2, 2],
            true,
        ]);
    });

    test('a version the archive moved between the plan and its refresh refuses the install after the refresh, before a record is written or apt installs anything', async () => {
        // Given - dev, whose archive holds tool at 0.9 when the plan reads it, and at 1.0 once the lists are refreshed
        const { dev, root, shelf } = bench();
        inArchive(dev, 'Package: tool\nVersion: 0.9\n', 0, 'tool');
        root.refreshing = () => {
            archived(dev, 'tool');
        };

        // When - tool is installed on the owner's word
        const told = await dev.command(...installing('tool'));

        // Then - refused by name, the refresh alone ran, the rights given back, nothing recorded
        expect([told, root.ran, root.ended, await recordOf(shelf, context, 'tool')]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: tool: apt holds "tool" at 1.0, not at the 0.9 the plan showed',
            ],
            ['apt-get update -qq'],
            1,
            undefined,
        ]);
    });

    test('a refresh of the lists of apt that fails refuses the install before apt is asked again, a record is written or another step runs', async () => {
        // Given - dev, whose apt cannot refresh its lists
        const { dev, root, shelf } = bench();
        root.refreshExit = 100;

        // When - tool is installed on the owner's word
        const told = await dev.command(...installing('tool'));

        // Then - refused by the refresh: apt asked once, at the plan, nothing recorded, the refresh alone run
        expect([
            told[0],
            told[2].startsWith('plugins.step-failed: tool: refresh the lists of apt: '),
            told[2].endsWith(' (exit 100)'),
            names.map((name) => asks(dev.ran, name)),
            await recordOf(shelf, context, 'tool'),
            root.ran,
            root.ended,
        ]).toStrictEqual([1, true, true, [1, 1, 1], undefined, ['apt-get update -qq'], 1]);
    });

    test('an update and a move refresh the lists of apt as the first step they carry, and ask apt again after it', async () => {
        // Given - tool installed
        const { dev, root } = bench();
        await dev.command(...installing('tool'));
        simulates(dev, 'tool');

        const refreshedFirst = async (...words: readonly string[]): Promise<readonly unknown[]> => {
            dev.ran.splice(0);
            root.ran.splice(0);
            let atRefresh = -1;
            root.refreshing = () => {
                atRefresh = asks(dev.ran, 'tool');
            };
            const [exit] = await dev.command(...words);
            const carried = root.ran.find((line) => !line.startsWith('apt-get remove '));
            return [exit, carried, atRefresh, asks(dev.ran, 'tool')];
        };

        // When - it is updated, then moved to apt
        const updated = await refreshedFirst(...updating('tool'));
        const moved = await refreshedFirst('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');

        // Then - each refreshed before its first change, apt asked once before and once after
        expect([updated, moved]).toStrictEqual([
            [0, 'apt-get update -qq', 1, 2],
            [0, 'apt-get update -qq', 1, 2],
        ]);
    });

    test('a cask step asks Homebrew again just before it runs: a version changed since the plan refuses it, and Homebrew installs nothing', async () => {
        // Given - a Mac whose Homebrew holds zed at 2.0, then at 2.1 once the plan's record is written
        const [mac, shelf] = aMac(confine);
        shelf.putting = () => {
            mac.answer(
                cask('zed').replace('"2.0"', '"2.1"'),
                0,
                'brew',
                'info',
                '--cask',
                '--json=v2',
                'zed',
            );
        };

        // When - zed is installed on the owner's word
        const told = await mac.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );

        // Then - refused by name, and Homebrew installed nothing
        expect([
            told,
            mac.ran.includes('env HOMEBREW_NO_AUTO_UPDATE=1 brew install --cask zed'),
        ]).toStrictEqual([
            [
                2,
                '',
                'plugins.no-such-package: zed: Homebrew holds "zed" at 2.1, not at the 2.0 the plan showed',
            ],
            false,
        ]);
    });

    // invariant: a plan reads apt's archive as it stands now, as the user, its lists and cache in a folder of its own
    // made, refreshed and removed by the plan, and never the machine's own lists, which it neither reads nor refreshes
    // nor asks root for (QA-FINAL's N2, plan amendment 156).
    test("a plan shows the version apt's archive holds now, read as the user into a folder of its own, never the machine's stale lists, which it leaves as they were", async () => {
        // Given - dev, whose own lists still name tool at 0.9, as the image left them, when the archive holds 1.0
        const { dev, root } = bench();
        inLists(dev, 'Package: tool\nVersion: 0.9\n', 0, 'tool');

        // When - the install of tool is planned
        const [exit, answered, said] = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - tool at the archive's 1.0; the folder made, refreshed as the user and removed; the lists never asked, root never asked
        expect([
            exit,
            said,
            answered.includes('"does":"install tool (1.0) with apt for tool"'),
            answered.includes('(0.9)'),
            archiveRan(dev.ran),
            names.map((name) => asksLists(dev.ran, name)),
            root.asked,
        ]).toStrictEqual([
            0,
            '',
            true,
            false,
            [archiveRead.made, archiveRead.room, archiveRead.update, archiveRead.removed],
            [0, 0, 0],
            [],
        ]);
    });

    test('a fresh machine whose lists are stale installs on its first try the version its plan showed: the carry refreshes the lists as root, then pins that version', async () => {
        // Given - dev, whose own lists name tool at 0.9 until root refreshes them to the archive's 1.0
        const { dev, root } = bench();
        inLists(dev, 'Package: tool\nVersion: 0.9\n', 0, 'tool');
        root.refreshing = () => {
            inLists(dev, 'Package: tool\nVersion: 1.0\n', 0, 'tool');
        };

        // When - the plan is shown, then the install carried with the digest of that plan
        const shown = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');
        const digest = /"digest":"(?<digest>[^"]+)"/u.exec(shown[1])?.groups?.digest ?? '';
        const told = await dev.command(...installing('tool'), '--seen', digest);

        // Then - installed on the first try: root refreshed the lists, then installed tool at the 1.0 the plan showed
        expect([shown[0], told[0], told[2], root.asked]).toStrictEqual([
            0,
            0,
            '',
            [
                [
                    'apt-get update -qq',
                    'apt-get install -y -qq tool=1.0',
                    'apt-get install -y -qq tool-data=1.0',
                    'apt-get install -y -qq git=1.0',
                ],
            ],
        ]);
    });

    test("an archive the user cannot refresh refuses the plan before anything is asked of apt, root or the record, and its folder is removed", async () => {
        // Given - dev, whose apt cannot refresh the plan's folder from its archive
        const { dev, root } = bench();
        dev.answer('', 100, ...archiveRead.update.split(' '));

        // When - the install of tool is planned
        const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');

        // Then - refused by the read, the folder removed, apt-cache and root never asked
        expect([
            told,
            archiveRan(dev.ran),
            names.map((name) => asks(dev.ran, name)),
            root.asked,
        ]).toStrictEqual([
            [
                1,
                '',
                `plugins.step-failed: tool: apt's archive could not be read as the user: ${archiveRead.update} (exit 100)`,
            ],
            [archiveRead.made, archiveRead.room, archiveRead.update, archiveRead.removed],
            [0, 0, 0],
            [],
        ]);
    });

    test('a plan that asks apt for nothing makes no folder and reads no archive', async () => {
        // Given - dev, and a plugin that installs by a script of its own
        const { dev } = bench();

        // When - its install is planned
        const [exit] = await dev.command('plugins', 'plan', '--on', 'dev', 'script');

        // Then - nothing of apt ran
        expect([exit, archiveRan(dev.ran)]).toStrictEqual([0, []]);
    });
});
