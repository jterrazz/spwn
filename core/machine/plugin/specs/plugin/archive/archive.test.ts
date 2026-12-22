import { settled } from '@spwn/test/double';

import { archiveRead, bench, inLists, installing, pointed } from '../__setup__/bench.ts';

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

// invariant: a plan reads apt's archive as it stands now, as the user, its lists and cache in a folder of its own
// made, refreshed and removed by the plan, and never the machine's own lists, which it neither reads nor refreshes
// nor asks root for; the carry refreshes them as root, then pins the version shown (QA-FINAL's N2, amendment 156).
describe('archive', () => {
    afterEach(settled);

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
                    'apt-get install -y -qq --no-remove tool=1.0',
                    'apt-get install -y -qq --no-remove tool-data=1.0',
                    'apt-get install -y -qq --no-remove git=1.0',
                ],
            ],
        ]);
    });

    test('an archive the user cannot refresh refuses the plan before anything is asked of apt, root or the record, and its folder is removed', async () => {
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
