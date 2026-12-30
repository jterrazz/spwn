import { settled } from '@spwn/test/double';

import { conformances } from '../../../../../engine/__tests__/extensiontest/conforms.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    bench,
    installing,
    laid,
    parsed,
    recordOf,
    removal,
    requiring,
    Shelf,
    simulates,
    updating,
} from '../../../__tests__/plugin/bench.ts';
import { compose, store } from '../../../composition.ts';

const context = background();

const removing = removal('tool');

// value: whether a line the machine ran is a script by its shell, never the read of the path a script creates.
function scriptRan(line: string): boolean {
    return line.startsWith('/bin/sh ') && !line.startsWith('/bin/sh -c test -e ');
}

describe('install', () => {
    afterEach(settled);

    // invariant: a plugin no source holds is said unknown before an install asks its word.
    test(
        'an install of a plugin no source holds is refused unknown before it asks anything',
        unknownPlugin,
    );

    test('testAnInstallIsRecordedBeforeItsManagerRunsAndReadAgainAfter: the record is begun from what the machine held, written before its manager runs, and read again after', async () => {
        // Given - dev, which holds git, the owner's
        const { dev, root, shelf } = bench();

        root.hold('tool-data', false);

        // When - tool is installed, on the owner's word
        const told = await dev.command(...installing('tool'));
        const before = parsed(root.first?.get('tool on dev'));
        const after = await recordOf(shelf, context, 'tool');

        // Then - root was asked once for the refresh of apt's lists and its three steps; only completed steps have receipts
        expect([told[0], told[2], root.asked]).toStrictEqual([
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
        expect([before?.added, after?.names, after?.added]).toStrictEqual([
            [],
            ['tool', 'tool-data', 'git'],
            ['tool', 'tool-data'],
        ]);
    });

    test('testAPluginWhoseSourceChangedRunsOnlyOnceNamedAgain: a changed app is refused to an update and to an install that does not name it, and runs once named again', async () => {
        // Given - tool installed, then its app changed in the Library, and a plugin that requires it
        const { dev, root, shelf } = bench();
        await dev.command(...installing('tool'));
        const first = await recordOf(shelf, context, 'tool');
        const changed = (root.library.get('tool') ?? '').replace(
            'app:\n',
            'app:\n    sudo: true\n',
        );
        root.library.set('tool', changed);
        root.library.set('needs-tool', requiring('tool'));
        dev.ran.splice(0);

        // When - it is updated, reached without its name, named again, then updated
        const updated = await dev.command(...updating('tool'));
        const reached = await dev.command(...installing('needs-tool'));
        const [refusedRan, asked] = [[...dev.ran], root.asked.length];
        const named = await dev.command(...installing('tool'));
        const askedNamed = root.asked.length;
        const again = await recordOf(shelf, context, 'tool');
        const after = await dev.command(...updating('tool'));

        // Then - refused twice before anything ran; named again it runs, records the new source, and updates
        expect([
            updated,
            reached,
            asked,
            refusedRan.includes('/bin/sh -c install-it'),
        ]).toStrictEqual([
            [2, '', 'plugins.source-changed: tool'],
            [2, '', 'plugins.source-changed: tool'],
            1,
            false,
        ]);
        expect([named[0], named[2], askedNamed, after[0], after[2]]).toStrictEqual([
            0,
            '',
            2,
            0,
            '',
        ]);
        expect([
            again?.source === first?.source,
            again?.source.startsWith('sha256:'),
            again?.added,
        ]).toStrictEqual([false, true, ['tool']]);
    });

    test('testARemovalTakesBackOnlyWhatWasRecorded: a removal takes back what the record added and the machine holds, after a simulation; git, the owner, stays', async () => {
        // Given - tool installed, and apt's simulation of its removal naming it alone
        const { dev, root, shelf } = bench();
        simulates(dev, 'tool');
        await dev.command(...installing('tool'));

        // When - it is removed
        const told = await dev.command(...removing);
        const record = await recordOf(shelf, context, 'tool');

        // Then - root removed tool alone, git is held still, and the record is gone
        expect([told[0], told[2], root.asked[1], root.held.get('git'), record]).toStrictEqual([
            0,
            '',
            ['apt-get remove -y -qq tool'],
            true,
            undefined,
        ]);
    });

    // invariant: apt installs as root (its provider says so), so its removal is an admin step whatever the manifest
    // says: a plugin that marks no `sudo: true` is removed through the port of root all the same.
    test('a removal by apt runs as root even where the manifest marks no need of sudo', async () => {
        // Given - a record of plain, which says no `sudo: true`, and dev holding it
        const { dev, root } = bench();
        const [started] = await dev.command(...installing('plain'));
        expect(started).toBe(0);
        root.asked.splice(0);
        simulates(dev, 'plain');

        // When - it is removed
        const told = await dev.command(...removal('plain'));

        // Then - root removed it, and apt never ran its removal as the user
        expect([
            told[0],
            told[2],
            root.asked.flat(),
            dev.ran.includes('apt-get remove -y -qq plain'),
        ]).toStrictEqual([0, '', ['apt-get remove -y -qq plain'], false]);
    });

    test('testARemovalThatWouldWidenIsRefusedBeforeRoot: a simulation that takes any other program refuses the removal before root', async () => {
        // Given - tool installed, and a simulation of its removal that also takes libowner
        const { dev, root, shelf } = bench();
        dev.answer('Remv tool [1.0]\nRemv libowner [2.0]\n', 0, 'apt-get', '-s', 'remove', 'tool');
        await dev.command(...installing('tool'));

        // When - it is removed
        const told = await dev.command(...removing);
        const record = await recordOf(shelf, context, 'tool');

        // Then - it is refused, root was not asked again, and the record stays
        expect([told, root.asked.length, record?.added]).toStrictEqual([
            [2, '', 'plugins.removal-widens: tool: libowner'],
            1,
            ['tool'],
        ]);
    });

    test.each([
        ['', 'install'],
        ['', 'remove'],
        [
            '{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":["tool"]',
            'install',
        ],
        [
            '{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":["tool"]',
            'remove',
        ],
        [
            '{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":[],"added":[]}',
            'install',
        ],
        [
            '{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":[],"added":[]}',
            'remove',
        ],
    ])(
        'testAnEmptyOrUnfinishedRecordRefusesBeforeRoot: over the record %p, %s is refused before root and before the machine is asked',
        async (document, act) => {
            // Given - a record of tool on dev that cannot be read
            const { dev, root, shelf } = bench();
            shelf.lay('tool on dev', document);
            dev.ran.splice(0);

            // When - the act meets it
            const told = await dev.command(...(act === 'install' ? installing('tool') : removing));

            // Then - it is refused, and nothing was asked of root or of the machine
            expect([told, root.asked, dev.ran]).toStrictEqual([
                [1, '', 'plugins.record-unreadable: tool on dev'],
                [],
                [],
            ]);
        },
    );

    test('testARecordNotWrittenStopsTheInstallBeforeItsManager: a record the memory refuses runs no manager and leaves what it held', async () => {
        // Given - a record of script, and a memory that refuses every write
        const { dev, root, shelf } = bench();
        shelf.lay('script on dev', laid('script'));
        shelf.refused = true;

        // When - tool is installed
        const told = await dev.command(...installing('tool'));
        const kept = await recordOf(shelf, context, 'script');

        // Then - it is refused after the refresh of apt's lists alone, before any manager installs, and the record held before is as it was
        expect([told, root.ran, root.ended, kept?.added]).toStrictEqual([
            [1, '', 'plugins.record-unwritten: tool: the disk is full'],
            ['apt-get update -qq'],
            1,
            ['script'],
        ]);
    });

    test('testAStepWhoseWritesAreUnknownAsksTheOwner: neither bare nor --yes gives the word for a script; the plugin named again does', async () => {
        // Given - dev
        const { dev } = bench();

        // When - the script is installed bare, with --yes, then with its name typed again
        const bare = await dev.command('plugins', 'install', '--on', 'dev', 'script');
        const yes = await dev.command('plugins', 'install', '--on', 'dev', 'script', '--yes');
        const unran = dev.ran.includes('/bin/sh -c install-it');
        const [exit, answered] = await dev.command(...installing('script'));

        // Then - the first two are refused and ran nothing; the third ran it and says why its writes are unknown
        expect([bare[0] !== 0, bare[2] !== '', yes[0] !== 0, yes[2] !== '', unran]).toStrictEqual([
            true,
            true,
            true,
            true,
            false,
        ]);
        expect([
            exit,
            dev.ran.includes('/bin/sh -c install-it'),
            answered.includes('"unknown":"it runs a script, whose writes are not declared"'),
        ]).toStrictEqual([0, true, true]);
    });

    test('testAStepThatClimbsToRootByItselfIsRefusedBeforeAnythingRuns: a step whose words call sudo by its path refuses the plan, given the word', async () => {
        // Given - dev
        const { dev, root } = bench();
        dev.ran.splice(0);

        // When - the plugin that climbs is installed on the owner's word
        const told = await dev.command(...installing('climber'));

        // Then - it is refused, root was not asked, and no shell ran
        expect([told, root.asked, dev.ran.filter(scriptRan)]).toStrictEqual([
            [2, '', 'plugins.escalates: climber: run the install script of climber'],
            [],
            [],
        ]);
    });

    test('testPluginsConformsToTheAPI: every concept of the API says nothing against the brick', async () => {
        // Given - the brick composed with a shelf and nothing else
        const part = compose({ shelf: new Shelf() });

        // When - each concept of the API is run on it
        const said: string[] = [];
        for (const [name, refusals] of conformances(part)) {
            const refused = await refusals();
            said.push(...refused.map((one) => `${name}: ${one}`));
        }

        // Then - none says anything against it
        expect([said, store.name]).toStrictEqual([[], 'plugins.installs']);
    });
});

async function unknownPlugin(): Promise<void> {
    // Given - no configured source provides a plugin called nope
    const { dev, root } = bench();

    const told = await dev.command('plugins', 'install', '--on', 'dev', 'nope');

    // Then - the command suggests the available alternatives and sends no request to root
    expect([told[0], told[2], root.asked]).toStrictEqual([
        2,
        'plugins.unknown: nope. Did you mean tool, plain, script?',
        [],
    ]);
}
