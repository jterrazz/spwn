import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    address,
    aMac,
    bench,
    bodyDigest,
    confine,
    fetchedPlugin,
    installing,
    recordOf,
    requiring,
    serve,
    updating,
} from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();

const fetching = ['curl', '-fsSL', '--globoff', '--proto', '=https', address];

function curls(ran: readonly string[]): number {
    return ran.filter((line) => line.startsWith('curl ')).length;
}

// value: dev with the fetched plugin and one that requires it, its first body installed and its record read.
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
    return line.startsWith('/bin/sh ') && !line.startsWith('/bin/sh -c test -e ');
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
        const rows = await shelf.rows(context);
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
            (JSON.parse(rows.get('script on mac') ?? '{}') as { begun?: boolean }).begun,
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
            [2, '', 'plugins.escalates: script: run the install script of script'],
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
        const told = await dev.command(...installing('fetched'));
        const record = await recordOf(shelf, context, 'fetched');

        // Then - one fetch, the body ran whole, nothing was read or written between, and the record keeps its digest
        expect([
            told[0],
            told[2],
            curls(dev.ran),
            dev.ran.includes(`/bin/sh -c ${body}`),
            dev.ran.some(
                (line) =>
                    line.startsWith('cat ') || line.startsWith('mktemp') || line.startsWith('sh /'),
            ),
            record?.body,
        ]).toStrictEqual([0, '', 1, true, false, bodyDigest(body)]);
    });

    test('testABodyServedDifferentlyAfterTheFetchNeverRuns: a body swapped while root is asked never runs, and the record keeps what ran', async () => {
        // Given - dev, and an address that serves another body once root is asked
        const { dev, root, shelf } = bench();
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
        const record = await recordOf(shelf, context, 'fetched');

        // Then - root was asked once, one fetch, the first body ran and the swapped one never
        expect([
            told[0],
            told[2],
            root.asked.length,
            curls(dev.ran),
            dev.ran.includes(`/bin/sh -c ${first}`),
            dev.ran.includes(`/bin/sh -c ${swapped}`),
            record?.body,
        ]).toStrictEqual([0, '', 1, 1, true, false, bodyDigest(first)]);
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

    test('testAFetchedScriptIsHashedRecordedAndRunsAgainOnlyOnceNamed: a fetched script is recorded with its body, and the same body runs nothing again', async () => {
        // Given - the fetched plugin installed with its first body
        const { dev, shelf } = await installedFirst();
        const first = await recordOf(shelf, context, 'fetched');
        const firstRan = [...dev.ran];
        dev.ran.splice(0);

        // When - it is installed again, its body unchanged
        const same = await dev.command(...installing('fetched'));

        // Then - its record keeps the address and the body, nothing was piped, and the same body ran nothing
        expect([first?.way, first?.body, first?.names, first?.added]).toStrictEqual([
            'script',
            bodyDigest('echo first\n'),
            [address],
            [],
        ]);
        expect([
            firstRan.includes('/bin/sh -c echo first\n'),
            firstRan.some((line) => line.includes('| sh')),
            same[0],
            dev.ran.includes('/bin/sh -c echo first\n'),
        ]).toStrictEqual([true, false, 0, false]);
    });

    test('testAFetchedScriptIsHashedRecordedAndRunsAgainOnlyOnceNamed: a changed body is refused to an update and to an install that does not name it, and runs once named again', async () => {
        // Given - the fetched plugin installed with its first body, then served another
        const { dev, shelf } = await installedFirst();
        serve(dev, 'echo second\n');
        dev.ran.splice(0);

        // When - it is updated, reached without its name, named again, then updated
        const updated = await dev.command(...updating('fetched'));
        const reached = await dev.command(...installing('needs-fetched'));
        const refusedRan = dev.ran.includes('/bin/sh -c echo second\n');
        const named = await dev.command(...installing('fetched'));
        const again = await recordOf(shelf, context, 'fetched');
        const after = await dev.command(...updating('fetched'));

        // Then - refused twice before the script ran; named again the new body ran, is recorded, and updates
        expect([updated, reached, refusedRan]).toStrictEqual([
            [2, '', 'plugins.source-changed: fetched: the body of its script changed'],
            [2, '', 'plugins.source-changed: fetched'],
            false,
        ]);
        expect([
            named[0],
            dev.ran.includes('/bin/sh -c echo second\n'),
            again?.body,
            after[0],
            after[2],
        ]).toStrictEqual([0, true, bodyDigest('echo second\n'), 0, '']);
    });

    test("a body that moved under an unchanged file is refused by the key whole, a person's word given or not, and the refusal names the exact command that confirms it", async () => {
        // Given - the fetched plugin installed with its first body, then served another while its file stays
        const { dev, part } = await installedFirst();
        serve(dev, 'echo second\n');
        dev.ran.splice(0);
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the key is prepared for it, on a person's word and with none
        const refusals = [];
        for (const asked of [given(context), context]) {
            refusals.push(
                await key?.prepare?.(asked, dev, '["fetched"]', []).then(
                    () => '',
                    (error: unknown) => (error instanceof Error ? error.message : ''),
                ),
            );
        }

        // Then - both refused before the new body ran
        const said =
            'plugins.source-changed: fetched: the body its script fetches changed while its file did not; run `spwn plugins install fetched --on dev --confirm fetched`';
        expect([refusals, dev.ran.includes('/bin/sh -c echo second\n')]).toStrictEqual([
            [said, said],
            false,
        ]);
    });

    test("a body that moved while a byte of the file changed too is refused by the key whole, a person's word given or not: the changed file plans no installer nobody announced", async () => {
        // Given - the fetched plugin installed with its first body, then served another while a byte of its file changed
        const { dev, part, root } = await installedFirst();
        serve(dev, 'echo second\n');
        root.library.set('fetched', `${fetchedPlugin}# one byte more\n`);
        dev.ran.splice(0);
        const key = (part.keys ?? []).find((one) => one.name === 'plugins');

        // When - the key is prepared for it, on the word and with none
        const refusals = [];
        for (const asked of [given(context), context]) {
            refusals.push(
                await key?.prepare?.(asked, dev, '["fetched"]', []).then(
                    () => '',
                    (error: unknown) => (error instanceof Error ? error.message : ''),
                ),
            );
        }

        // Then - both refused before the new body ran, naming the command that confirms it
        const said =
            'plugins.source-changed: fetched: the body its script fetches changed since its install; run `spwn plugins install fetched --on dev --confirm fetched`';
        expect([refusals, dev.ran.includes('/bin/sh -c echo second\n')]).toStrictEqual([
            [said, said],
            false,
        ]);
    });
});
