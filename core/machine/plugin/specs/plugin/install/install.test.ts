import { settled } from '@spwn/test/double';

import { conformances } from '../../../../../engine/specs/extensiontest/host/__setup__/conforms.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose, store } from '../../../composition.ts';
import type { Install } from '../../../contract/documents.ts';
import {
    address,
    aMac,
    bench,
    bodyDigest,
    confine,
    digest,
    fetchedPlugin,
    recordOf,
    serve,
    Shelf,
    simulates,
} from '../__setup__/bench.ts';

const context = background();

function read(raw: string | undefined): Install | undefined {
    return raw === undefined ? undefined : (JSON.parse(raw) as Install);
}

describe('install', () => {
    afterEach(settled);

    test('testAnInstallIsRecordedBeforeItsManagerRunsAndReadAgainAfter: the record is begun from what the machine held, written before root, and read again after', async () => {
        // Given - dev, which holds git, the owner's
        const { dev, root, shelf } = bench();

        // When - tool is installed, on the owner's word
        const told = await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');

        // Then - root was asked once for the three steps, the record before them added what dev did not hold, and
        // after them it keeps only what dev holds now
        expect([told[0], told[2], root.asked]).toStrictEqual([
            0,
            '',
            [
                [
                    'apt-get install -y -qq tool',
                    'apt-get install -y -qq tool-data',
                    'apt-get install -y -qq git',
                ],
            ],
        ]);
        expect(read(root.seen[0]?.get('tool on dev'))?.added).toStrictEqual(['tool', 'tool-data']);
        const after = await recordOf(shelf, context, 'tool');
        expect([after?.names, after?.added]).toStrictEqual([['tool', 'tool-data', 'git'], ['tool']]);
    });

    test('testAPluginWhoseSourceChangedRunsOnlyOnceNamedAgain: a changed app is refused to an update and to an install that does not name it, and runs once named again', async () => {
        // Given - tool installed, then its app changed in the Library, and a plugin that requires it
        const { dev, root, shelf } = bench();
        await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');
        const first = await recordOf(shelf, context, 'tool');
        root.library.set(
            'tool',
            (root.library.get('tool') ?? '').replace('app:\n', 'app:\n    needs: [sudo]\n'),
        );
        root.library.set(
            'needs-tool',
            "kind: plugin\nsummary: 'Needs the tool.'\nrequires: [tool]\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n",
        );
        dev.ran.splice(0);

        // When - it is updated, reached without its name, then named again, then updated
        const [, , updated] = await dev.command('plugins', 'update', '--on', 'dev', 'tool');
        const [, , reached] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'needs-tool',
            '--confirm',
            'needs-tool',
        );
        const refusedRan = [...dev.ran];
        const asked = root.asked.length;
        const [named, , namedRefused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'tool',
            '--confirm',
            'tool',
        );
        const again = await recordOf(shelf, context, 'tool');
        const [after, , afterRefused] = await dev.command('plugins', 'update', '--on', 'dev', 'tool');

        // Then - the first two are refused before anything ran, and named again it runs, records the new source,
        // and is updated
        expect([updated, reached, asked, refusedRan.includes('sh -c install-it')]).toStrictEqual([
            'plugins.source-changed: tool',
            'plugins.source-changed: tool',
            1,
            false,
        ]);
        expect([named, namedRefused, root.asked.length]).toStrictEqual([0, '', 2]);
        expect([
            again?.source === first?.source,
            again?.source.startsWith('sha256:'),
            again?.added,
        ]).toStrictEqual([false, true, ['tool']]);
        expect([after, afterRefused]).toStrictEqual([0, '']);
    });

    test('testARemovalTakesBackOnlyWhatWasRecorded: a removal takes back what the record added and the machine holds, after a simulation; git, the owner, stays', async () => {
        // Given - tool installed, and apt's simulation of its removal naming it alone
        const { dev, root, shelf } = bench();
        simulates(dev, 'tool');
        await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');

        // When - it is removed
        const [exit, , refused] = await dev.command('plugins', 'remove', '--on', 'dev', 'tool', '--yes');

        // Then - root removed tool alone, git is held still, and the record is gone
        expect([exit, refused, root.asked[1], root.held.get('git')]).toStrictEqual([
            0,
            '',
            ['apt-get remove -y -qq tool'],
            true,
        ]);
        expect(await recordOf(shelf, context, 'tool')).toBeUndefined();
    });

    test('testARemovalRunsAsRootOnlyWhereTheManifestNeedsIt: a removal the manifest does not mark runs as the user', async () => {
        // Given - a record of plain, which says no `needs: sudo`, and dev holding it
        const { dev, root, shelf } = bench();
        shelf.lay(
            'plain on dev',
            `{"kind":"install","machine":"dev","plugin":"plain","way":"apt","names":["plain"],"added":["plain"],"source":"${digest}"}`,
        );
        root.hold('plain', true);
        simulates(dev, 'plain');
        dev.answer('', 0, 'apt-get', 'remove', '-y', '-qq', 'plain');

        // When - it is removed
        const [exit, , refused] = await dev.command('plugins', 'remove', '--on', 'dev', 'plain', '--yes');

        // Then - root was never asked, and apt ran as the user
        expect([exit, refused, root.asked, dev.ran.includes('apt-get remove -y -qq plain')]).toStrictEqual([
            0,
            '',
            [],
            true,
        ]);
    });

    test('testARemovalThatWouldWidenIsRefusedBeforeRoot: a simulation that takes any other program refuses the removal before root', async () => {
        // Given - tool installed, and a simulation of its removal that also takes libowner
        const { dev, root, shelf } = bench();
        dev.answer('Remv tool [1.0]\nRemv libowner [2.0]\n', 0, 'apt-get', '-s', 'remove', 'tool');
        await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');

        // When - it is removed
        const [, , refused] = await dev.command('plugins', 'remove', '--on', 'dev', 'tool', '--yes');

        // Then - it is refused, root was not asked again, and the record stays
        expect([refused, root.asked.length]).toStrictEqual([
            'plugins.removal-widens: tool: libowner',
            1,
        ]);
        expect(await recordOf(shelf, context, 'tool')).toBeDefined();
    });

    test.each([
        '',
        '{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":["tool"]',
        '{"kind":"install","machine":"dev","plugin":"tool","way":"apt","names":[],"added":[]}',
    ])(
        'testAnEmptyOrUnfinishedRecordRefusesBeforeRoot: an act over the record %p is refused before root and before the machine is asked',
        async (document) => {
            for (const act of [
                ['plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool'],
                ['plugins', 'remove', '--on', 'dev', 'tool', '--yes'],
            ]) {
                // Given - a record of tool on dev that cannot be read
                const { dev, root, shelf } = bench();
                shelf.lay('tool on dev', document);
                dev.ran.splice(0);

                // When - the act meets it
                const [, , refused] = await dev.command(...act);

                // Then - it is refused, and nothing was asked of root or of the machine
                expect([refused, root.asked, dev.ran]).toStrictEqual([
                    'plugins.record-unreadable: tool on dev',
                    [],
                    [],
                ]);
            }
        },
    );

    test('testARecordNotWrittenStopsTheInstallBeforeItsManager: a record the memory refuses runs no manager and leaves what it held', async () => {
        // Given - a record of script, and a memory that refuses every write
        const { dev, root, shelf } = bench();
        shelf.lay(
            'script on dev',
            `{"kind":"install","machine":"dev","plugin":"script","way":"apt","names":["x"],"added":["x"],"source":"${digest}"}`,
        );
        shelf.refused = true;

        // When - tool is installed
        const [, , refused] = await dev.command('plugins', 'install', '--on', 'dev', 'tool', '--confirm', 'tool');

        // Then - it is refused before root, and the record held before is as it was
        expect([refused, root.asked]).toStrictEqual([
            'plugins.record-unwritten: tool: the disk is full',
            [],
        ]);
        expect((await recordOf(shelf, context, 'script'))?.added).toStrictEqual(['x']);
    });

    test('testAStepWhoseWritesAreUnknownAsksTheOwner: neither bare nor --yes gives the word for a script; the plugin named again does', async () => {
        // Given - dev
        const { dev } = bench();

        // When - the script is installed bare, with --yes, then with its name typed again
        const bare = await dev.command('plugins', 'install', '--on', 'dev', 'script');
        const yes = await dev.command('plugins', 'install', '--on', 'dev', 'script', '--yes');
        const unran = dev.ran.includes('sh -c install-it');
        const [exit, answered] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'script',
            '--confirm',
            'script',
        );

        // Then - the first two are refused and ran nothing, and the third ran it and says why its writes are unknown
        expect([bare[0] !== 0, bare[2] !== '', yes[0] !== 0, yes[2] !== '', unran]).toStrictEqual([
            true,
            true,
            true,
            true,
            false,
        ]);
        expect([
            exit,
            dev.ran.includes('sh -c install-it'),
            answered.includes('"unknown":"it runs a script, whose writes are not declared"'),
        ]).toStrictEqual([0, true, true]);
    });

    test('testAStepThatClimbsToRootByItselfIsRefusedBeforeAnythingRuns: a step whose words call sudo by its path refuses the plan, given the word', async () => {
        // Given - dev
        const { dev, root } = bench();
        dev.ran.splice(0);

        // When - the plugin that climbs is installed on the owner's word
        const [, , refused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'climber',
            '--confirm',
            'climber',
        );

        // Then - it is refused, root was not asked, and no shell ran
        expect([
            refused,
            root.asked,
            dev.ran.filter((line) => line.startsWith('sh ')),
        ]).toStrictEqual(['plugins.escalates: climber: run the install script of climber', [], []]);
    });

    test('testAScriptCallingOsascriptByItselfIsRefusedOnAMac: on a Mac a script runs confined, a cask bare, and with no confinement a script is refused', async () => {
        // Given - a Mac with the confinement, and one without
        const [machine, shelf] = aMac(confine);
        const [bare] = aMac(undefined);

        // When - the script is installed on each, and the cask on the first
        const [, , refused] = await machine.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'script',
            '--confirm',
            'script',
        );
        const scriptRan = [...machine.ran];
        const kept = (await shelf.rows(context)).has('script on mac');
        machine.ran.splice(0);
        const [caskExit, , caskRefused] = await machine.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );
        const [, , bareRefused] = await bare.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'script',
            '--confirm',
            'script',
        );

        // Then - the confined script is refused by the sandbox and kept no record, its bare words never ran; the
        // cask ran bare; and with no confinement the script is refused before it runs
        expect([
            refused.startsWith('plugins.step-failed: script: run the install script of script (exit 126)'),
            scriptRan.includes('sh -c install-it'),
            scriptRan.includes(confine(['sh', '-c', 'install-it']).join(' ')),
            kept,
        ]).toStrictEqual([true, false, true, false]);
        expect([
            caskExit,
            caskRefused,
            machine.ran.includes('brew install --cask zed'),
            machine.ran.some((line) => line.startsWith('/usr/bin/sandbox-exec')),
        ]).toStrictEqual([0, '', true, false]);
        expect([bareRefused, bare.ran.some((line) => line.includes('install-it'))]).toStrictEqual([
            'plugins.escalates: script: run the install script of script',
            false,
        ]);
    });

    test('testAFetchedScriptRunsTheBytesItHashedAndNothingReadAfter: the bytes fetched once are the bytes that run, and a body that mentions sudo is data', async () => {
        // Given - dev, and an address that serves a body mentioning sudo
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        const body = '# needs no sudo\necho first\n';
        serve(dev, body);
        dev.ran.splice(0);

        // When - the fetched plugin is installed
        const [exit, , refused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'fetched',
            '--confirm',
            'fetched',
        );

        // Then - one fetch, the body ran whole, nothing was read or written between, and the record keeps its digest
        expect([exit, refused]).toStrictEqual([0, '']);
        expect([
            dev.ran.filter((line) => line.startsWith('curl ')).length,
            dev.ran.includes(`sh -c ${body}`),
            dev.ran.some(
                (line) => line.startsWith('cat ') || line.startsWith('mktemp') || line.startsWith('sh /'),
            ),
        ]).toStrictEqual([1, true, false]);
        expect((await recordOf(shelf, context, 'fetched'))?.body).toBe(bodyDigest(body));
    });

    test('testABodyServedDifferentlyAfterTheFetchNeverRuns: a body swapped while root is asked never runs, and the record keeps what ran', async () => {
        // Given - dev, and an address that serves another body once root is asked
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        const [first, swapped] = ['echo first\n', 'echo swapped\n'];
        serve(dev, first);
        dev.answer('', 0, 'sh', '-c', swapped);
        root.authorizing = () => {
            dev.answer(swapped, 0, 'curl', '-fsSL', '--proto', '=https', address);
        };
        dev.ran.splice(0);

        // When - tool and the fetched plugin are installed in one plan
        const [exit, , refused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'tool',
            'fetched',
            '--confirm',
            'tool fetched',
        );

        // Then - root was asked once, one fetch, the first body ran and the swapped one never
        expect([exit, refused, root.asked.length]).toStrictEqual([0, '', 1]);
        expect([
            dev.ran.filter((line) => line.startsWith('curl ')).length,
            dev.ran.includes(`sh -c ${first}`),
            dev.ran.includes(`sh -c ${swapped}`),
        ]).toStrictEqual([1, true, false]);
        expect((await recordOf(shelf, context, 'fetched'))?.body).toBe(bodyDigest(first));
    });

    test('testABodyPastTheLimitIsRefusedBeforeAnythingRuns: a body past 128 KiB refuses the plan in a sentence that names the limit', async () => {
        // Given - dev, and an address that serves one byte past the limit
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        serve(dev, '#'.repeat(128 * 1024 + 1));
        dev.ran.splice(0);

        // When - tool and the fetched plugin are installed
        const [, , refused] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'tool',
            'fetched',
            '--confirm',
            'tool fetched',
        );

        // Then - refused, root not asked, no shell ran, nothing recorded
        expect([
            refused,
            root.asked,
            dev.ran.some((line) => line.startsWith('sh ')),
            await recordOf(shelf, context, 'fetched'),
        ]).toStrictEqual([
            `plugins.script-too-large: fetched: ${address} serves 131073 bytes, past the 131072 (128 KiB) a machine takes in one word`,
            [],
            false,
            undefined,
        ]);
    });

    test('testAFetchedScriptIsHashedRecordedAndRunsAgainOnlyOnceNamed: a changed body is refused until the plugin is named again, and the same body runs nothing again', async () => {
        // Given - dev, the fetched plugin and one that requires it
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        root.library.set(
            'needs-fetched',
            "kind: plugin\nsummary: 'Needs the fetched script.'\nrequires: [fetched]\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n",
        );
        serve(dev, 'echo first\n');

        // When - it is installed, installed again, then the address serves another body
        const [exit] = await dev.command('plugins', 'install', '--on', 'dev', 'fetched', '--confirm', 'fetched');
        const first = await recordOf(shelf, context, 'fetched');
        const firstRan = [...dev.ran];
        dev.ran.splice(0);
        const [sameExit] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'fetched',
            '--confirm',
            'fetched',
        );
        const sameRan = [...dev.ran];
        serve(dev, 'echo second\n');
        dev.ran.splice(0);
        const [, , updated] = await dev.command('plugins', 'update', '--on', 'dev', 'fetched');
        const [, , reached] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'needs-fetched',
            '--confirm',
            'needs-fetched',
        );
        const refusedRan = [...dev.ran];
        const [namedExit] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            'fetched',
            '--confirm',
            'fetched',
        );
        const again = await recordOf(shelf, context, 'fetched');
        const [updateExit, , updateRefused] = await dev.command('plugins', 'update', '--on', 'dev', 'fetched');

        // Then - each answer is the one its body asks for
        expect([exit, first?.way, first?.body, first?.names, first?.added]).toStrictEqual([
            0,
            'script',
            bodyDigest('echo first\n'),
            [address],
            [],
        ]);
        expect([
            firstRan.includes('sh -c echo first\n'),
            firstRan.some((line) => line.includes('| sh')),
            sameExit,
            sameRan.includes('sh -c echo first\n'),
        ]).toStrictEqual([true, false, 0, false]);
        expect([updated, reached, refusedRan.includes('sh -c echo second\n')]).toStrictEqual([
            'plugins.source-changed: fetched: the body of its script changed',
            'plugins.source-changed: fetched',
            false,
        ]);
        expect([namedExit, dev.ran.includes('sh -c echo second\n'), again?.body]).toStrictEqual([
            0,
            true,
            bodyDigest('echo second\n'),
        ]);
        expect([updateExit, updateRefused]).toStrictEqual([0, '']);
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
