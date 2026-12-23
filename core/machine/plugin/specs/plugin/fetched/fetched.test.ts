import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { digestOf, planning, seeing } from '../__setup__/asked.ts';
import {
    address,
    aMac,
    archiveRead,
    bench,
    confine,
    fetchedPlugin,
    fetchOf,
    installing,
    recordOf,
    requiring,
    scriptSum,
    serve,
    updating,
} from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

const fetching = fetchOf(address);

function curls(ran: readonly string[]): number {
    return ran.filter((line) => line.startsWith('curl ')).length;
}

// value: dev with the fetched plugin and one that requires it, installed while its address served its first body.
async function installedFirst(): Promise<Bench> {
    const benched = bench();
    benched.root.library.set('fetched', fetchedPlugin);
    benched.root.library.set('needs-fetched', requiring('fetched'));
    serve(benched.dev, 'echo first\n');
    await benched.dev.command(...installing('fetched'));
    return benched;
}

// value: whether a line the machine ran is a script by its shell, never the read of the path a script creates.
function shellRan(line: string): boolean {
    return (
        line.startsWith('/bin/sh ') &&
        !line.startsWith('/bin/sh -c test -e ') &&
        line !== archiveRead.update
    );
}

describe('fetched', () => {
    afterEach(settled);

    test('testAScriptCallingOsascriptByItselfIsRefusedOnAMac: on a Mac a script runs confined, a cask bare, and with no confinement a script is refused', async () => {
        // Given - a Mac with the confinement, and one without
        const [machine, shelf] = aMac(confine);
        const [bare] = aMac(undefined);

        // When - the script is installed on each, and the cask on the first
        const script = await machine.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'script',
            '--confirm',
            'script',
        );
        const scriptRan = new Set(machine.ran);
        const left = await recordOf(shelf, context, 'script', 'mac');
        machine.ran.splice(0);
        const cask = await machine.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );
        const unconfined = await bare.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'script',
            '--confirm',
            'script',
        );

        // Then - the confined script is refused by the sandbox, its record left begun, and its bare words never ran
        expect([
            script,
            scriptRan.has('/bin/sh -c install-it'),
            scriptRan.has(confine(['/bin/sh', '-c', 'install-it']).join(' ')),
            left?.begun,
        ]).toStrictEqual([
            [1, '', 'plugins.step-failed: script: run the install script of script (exit 126)'],
            false,
            true,
            true,
        ]);
        expect([
            cask[0],
            cask[2],
            machine.ran.includes(
                'env HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_AUTOREMOVE=1 brew install --cask zed',
            ),
            machine.ran.some((line) => line.startsWith('/usr/bin/sandbox-exec')),
        ]).toStrictEqual([0, '', true, false]);
        expect([unconfined, bare.ran.some((line) => line.includes('install-it'))]).toStrictEqual([
            [
                2,
                '',
                `plugins.escalates: script: run the install script of script:\ninline command from plugin ${scriptSum}:\n+install-it`,
            ],
            false,
        ]);
    });

    test('testAFetchedScriptRunsTheBytesItFetchedAndNothingReadAfter: the bytes fetched once are the bytes that run, a body that mentions sudo is data, and no digest of it is recorded', async () => {
        // Given - dev, and an address that serves a body mentioning sudo
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        const body = '# needs no sudo\necho first\n';
        serve(dev, body);
        dev.ran.splice(0);

        // When - the fetched plugin is installed
        const told = await dev.command(...installing('fetched'));
        const record = await recordOf(shelf, context, 'fetched');

        // Then - one fetch, the body ran whole, nothing was read or written between, and the record holds no body
        expect([
            told[0],
            told[2],
            curls(dev.ran),
            dev.ran.includes(`/bin/sh -c ${body}`),
            dev.ran.some(
                (line) =>
                    line.startsWith('cat ') || line.startsWith('mktemp') || line.startsWith('sh /'),
            ),
            Object.keys(record ?? {}).includes('body'),
        ]).toStrictEqual([0, '', 1, true, false, false]);
    });

    test('testABodyServedDifferentlyAfterTheFetchNeverRuns: a body swapped while root is asked never runs', async () => {
        // Given - dev, and an address that serves another body once root is asked
        const { dev, root } = bench();
        root.library.set('fetched', fetchedPlugin);
        const [first, swapped] = ['echo first\n', 'echo swapped\n'];
        serve(dev, first);
        dev.answer('', 0, '/bin/sh', '-c', swapped);
        root.authorizing = () => {
            dev.answer(swapped, 0, ...fetching);
        };
        dev.ran.splice(0);

        // When - tool and the fetched plugin are installed in one plan
        const told = await dev.command(...installing('tool', 'fetched'));

        // Then - root was asked once, one fetch, the first body ran and the swapped one never
        expect([
            told[0],
            told[2],
            root.asked.length,
            curls(dev.ran),
            dev.ran.includes(`/bin/sh -c ${first}`),
            dev.ran.includes(`/bin/sh -c ${swapped}`),
        ]).toStrictEqual([0, '', 1, 1, true, false]);
    });

    test('testABodyPastTheLimitIsRefusedBeforeAnythingRuns: a body past 128 KiB refuses the plan in a sentence that names the limit', async () => {
        // Given - dev, and an address that serves one byte past the limit
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        serve(dev, '#'.repeat(128 * 1024 + 1));
        dev.ran.splice(0);

        // When - tool and the fetched plugin are installed
        const told = await dev.command(...installing('tool', 'fetched'));
        const record = await recordOf(shelf, context, 'fetched');

        // Then - refused, root not asked, no shell ran, nothing recorded
        expect([told, root.asked, dev.ran.some(shellRan), record]).toStrictEqual([
            [
                2,
                '',
                `plugins.script-too-large: fetched: ${address} serves 131073 bytes, past the 131072 (128 KiB) a machine takes in one word`,
            ],
            [],
            false,
            undefined,
        ]);
    });

    test.each([
        [28, 'plugins.step-failed', 'did not answer whole within 60 seconds'],
        [63, 'plugins.script-too-large', 'serves more than the 131072 bytes Spwn takes'],
        [56, 'plugins.step-failed', 'stopped before its whole answer came'],
    ])(
        'a plan whose address curl gives up on with %i is refused in words that name the address',
        async (exit, code, why) => {
            // Given - an address curl gives up on
            const { dev, root } = bench();
            root.library.set('fetched', fetchedPlugin);
            dev.answer('', exit, ...fetching);

            // When - it is planned
            const told = await dev.command(...planning('fetched'));

            // Then - the address and the limit are said, and no shell ran
            expect(told[0]).not.toBe(0);
            expect(told[2]).toBe(`${code}: fetched: ${address} ${why}`);
            expect(dev.ran.some(shellRan)).toBe(false);
        },
    );

    test('a fetched script is recorded by its address, and installed again it fetches nothing and runs nothing', async () => {
        // Given - the fetched plugin installed
        const { dev, shelf } = await installedFirst();
        const first = await recordOf(shelf, context, 'fetched');
        const firstRan = [...dev.ran];
        dev.ran.splice(0);

        // When - it is installed again
        const same = await dev.command(...installing('fetched'));

        // Then - its record keeps the address, nothing was piped, and the second install fetched and ran nothing
        expect([first?.way, first?.names, first?.added]).toStrictEqual(['script', [address], []]);
        expect([
            firstRan.includes('/bin/sh -c echo first\n'),
            firstRan.some((line) => line.includes('| sh')),
            same[0],
            curls(dev.ran),
            dev.ran.some(shellRan),
        ]).toStrictEqual([true, false, 0, 0, false]);
    });

    // invariant: a plan reads the script its maker serves, and its digest holds those bytes: an install given it runs
    // them or asks for another review.
    test('an address that serves other bytes than the plan read refuses the install given its digest, and a new review runs them', async () => {
        // Given - a plan of the fetched plugin, then another script at the same address
        const { dev, root, shelf } = bench();
        root.library.set('fetched', fetchedPlugin);
        serve(dev, 'echo first\n');
        const reviewed = await dev.command(...planning('fetched'));
        const first = await recordOf(shelf, context, 'fetched');
        serve(dev, 'echo second\n');

        // When - it is installed by the first plan, planned again, then installed by the second
        const stale = await dev.command(...seeing(digestOf(reviewed), 'fetched'));
        const ranStale = dev.ran.some((line) => line.startsWith('/bin/sh -c echo '));
        const again = await dev.command(...planning('fetched'));
        const installed = await dev.command(...seeing(digestOf(again), 'fetched'));

        // Then - the plan ran and recorded nothing, the first digest is refused, and the second runs what it read
        expect([
            reviewed[0],
            first,
            reviewed[1].includes('this plan read its script at sha256:'),
        ]).toStrictEqual([0, undefined, true]);
        expect([stale[2].startsWith('plugins.plan-changed'), ranStale]).toStrictEqual([
            true,
            false,
        ]);
        expect([
            installed[0],
            dev.ran.includes('/bin/sh -c echo second\n'),
            dev.ran.includes('/bin/sh -c echo first\n'),
        ]).toStrictEqual([0, true, false]);
    });

    // invariant: an update of a plugin installed by the script its maker serves fetches that script again and runs it,
    // as its maker's installer updates what it installed when run again; its step names the address as an install's
    // does, and no body is recorded or compared (DECISIONS of 2026-12-14, the orchestrator's arbitration (b) on S4).
    test('an update of a fetched script fetches it again and runs what its address serves now', async () => {
        // Given - the fetched plugin installed with its first body, then served another
        const { dev, shelf } = await installedFirst();
        const before = await recordOf(shelf, context, 'fetched');
        serve(dev, 'echo second\n');
        dev.ran.splice(0);

        // When - it is updated
        const updated = await dev.command(...updating('fetched'));
        const after = await recordOf(shelf, context, 'fetched');

        // Then - the update fetched once, ran the body served now, showed the fetched step, and kept the record
        expect([
            updated[0],
            updated[2],
            curls(dev.ran),
            dev.ran.includes('/bin/sh -c echo second\n'),
            updated[1].includes(
                `run the install script of fetched, fetched from ${address} as the install runs`,
            ),
            after,
        ]).toStrictEqual([0, '', 1, true, true, before]);
    });

    // invariant: an install holds what the address of a script serves to nothing (DECISIONS of 2026-12-14, "answers to
    // the 12 questions", ruling 1): a body served differently since the install refuses no install, and is fetched by
    // none while the plugin's record is settled, named again or not; the update alone runs it again.
    test('a body served differently since the install refuses no install, named again or not, and none of them fetches or runs it', async () => {
        // Given - the fetched plugin installed with its first body, then served another
        const { dev } = await installedFirst();
        serve(dev, 'echo second\n');
        dev.ran.splice(0);

        // When - it is reached without its name, then named again
        const reached = await dev.command(...installing('needs-fetched'));
        const before = [curls(dev.ran), dev.ran.includes('/bin/sh -c echo second\n')];
        const named = await dev.command(...installing('fetched'));

        // Then - none refused, and none fetched or ran the script
        expect([reached[0], reached[2], before]).toStrictEqual([0, '', [0, false]]);
        expect([
            named[0],
            curls(dev.ran),
            dev.ran.includes('/bin/sh -c echo second\n'),
        ]).toStrictEqual([0, 0, false]);
    });

    test('a body served differently under an unchanged file is nothing to the key, which plans no step and fetches nothing', async () => {
        // Given - the fetched plugin installed with its first body, then served another while its file stays
        const { dev, part } = await installedFirst();
        serve(dev, 'echo second\n');
        dev.ran.splice(0);
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the key is prepared for it, on a person's word and with none
        const planned = [];
        for (const asked of [given(context), context]) {
            const prepared = await key?.prepare?.(asked, dev, '["fetched"]', []);
            planned.push((prepared?.steps ?? []).map((step) => step.does()));
        }

        // Then - no step either time, and nothing fetched
        expect([planned, curls(dev.ran)]).toStrictEqual([[[], []], 0]);
    });

    test('a file changed since the install is planned again by the key, marked, whatever its address serves now, and the plan runs nothing of it', async () => {
        // Given - the fetched plugin installed with its first body, then served another while a byte of its file changed
        const { dev, part, root } = await installedFirst();
        serve(dev, 'echo second\n');
        root.library.set('fetched', `${fetchedPlugin}permissions: [full-disk-access]\n`);
        dev.ran.splice(0);
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the key is prepared for it
        const prepared = await key?.prepare?.(given(context), dev, '["fetched"]', []);
        const does = (prepared?.steps ?? []).map((step) => step.does());

        // Then - one step, marked as changed since its install, refused for no body, and nothing of it run by the plan
        expect([
            does.length,
            does.every((one) => one.includes('changed since its install')),
            dev.ran.some(shellRan),
        ]).toStrictEqual([1, true, false]);
    });
});
