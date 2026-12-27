import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { specificationsOf, tierOf } from '../../tiers.ts';
import { collected, failure, listedNames, passedLine, pattern, ranOnce, unrun } from '../names.ts';
import { tierRead } from '../read.ts';
import { started } from './__fixtures__/started.ts';

// value: the JUnit report of a listing run of a suite `runner`, an inner describe in it, its last test named as given.
const report = (last: string): string =>
    [
        '<testsuite name="runner.spec.ts" file="runner.spec.ts">',
        '<testsuite name="runner">',
        '<testcase name="exit &quot;300&quot; &lt;is&gt; refused"><skipped /></testcase>',
        '<testsuite name="groups">',
        '<testcase name="a signal ends them"><skipped /></testcase>',
        '</testsuite>',
        `<testcase name="${last}"><skipped /></testcase>`,
        '</testsuite>',
        '</testsuite>',
    ].join('\n');

const head = (names: string): string => `import { ${names} } from '@spwn/test/cell';\n`;

// invariant: what the router decides is pure and holds on any host: the tier a specification declares, the
// specification a test imports, the names a suite declares, and the name a cell is asked to run.
describe('route', () => {
    test('listing cells needs no table of seconds, but dealing a part still does', () => {
        // Given - the router without its table, beside the same services
        const source = join(import.meta.dir, '../..');
        const folder = mkdtempSync(join(tmpdir(), 'route-'));
        try {
            for (const name of readdirSync(source).filter((entry) => entry !== 'route')) {
                symlinkSync(join(source, name), join(folder, name));
            }
            cpSync(join(source, 'route'), join(folder, 'route'), {
                filter: (path) => basename(path) !== 'seconds.txt',
                recursive: true,
            });
            const route = (mode: string, ...words: string[]) =>
                Bun.spawnSync([process.execPath, join(folder, 'route/route.ts'), mode, ...words]);
            const cells = route('cells', './packages/test/route');
            const part = route('deal', '--part=1/2', './packages/test/route');

            // Then - only the part reports the missing table
            expect(cells.exitCode).toBe(0);
            expect(part.exitCode).not.toBe(0);
            expect(part.stderr.toString()).toContain('seconds.txt');
        } finally {
            rmSync(folder, { force: true, recursive: true });
        }
    });

    test('the tier of a specification is read from the services it declares, and a cell beside a contract is refused', () => {
        // Given - a specification of each tier, and one that declares both
        const emulated =
            'export const { cleanup, integration } = specification.integration({ services: { mac: macos.compose() } });\n';
        const celled = `${head('cell')}export const { cleanup, cli } = specification.cli(built, { services: { cell: cell({ as: 'alice' }) } });\n`;
        const contracted = `${head('contract')}export const { cleanup, integration } = specification.integration({ services: { vm: contract() } });\n`;
        const both = `${head('cell, contract')}specification.integration({ services: { box: cell(), vm: contract() } });\n`;

        // Then - each is named by its tier, and the last is refused
        expect([
            tierOf('a.specification.ts', emulated),
            tierOf('b.specification.ts', celled),
            tierOf('c.specification.ts', contracted),
        ]).toStrictEqual(['emulated', 'cell', 'contract']);
        expect(
            tierOf(
                'e.specification.ts',
                "import { cell } from '../../cell/src/service.ts';\nspecification.integration({ services: { cell: cell() } });\n",
            ),
        ).toBe('cell');
        expect(() => tierOf('d.specification.ts', both)).toThrow(
            'refused: d.specification.ts declares a cell() and a contract()',
        );
    });

    test("the tier of a specification the router imports is its services' own, where its text alone would misread it", async () => {
        // Given - a specification that declares a cell under another name
        const file = join(import.meta.dir, '__fixtures__/renamed.specification.ts');
        const read = [tierOf(file, readFileSync(file, 'utf8')), await tierRead(file)];

        // Then - its text reads no cell, and its services say cell
        expect(read).toStrictEqual(['emulated', 'cell']);
    });

    test('a specification the builder does not build is read from its text, never imported, so nothing it declares starts', async () => {
        // Given - a specification of another builder, whose module starts a server as it loads
        const file = join(import.meta.dir, '__fixtures__/foreign.specification.ts');
        const read = await tierRead(file);

        // Then - it is of the emulated tier, and its module never ran
        expect([read, started]).toStrictEqual(['emulated', []]);
    });

    test('a cell suite whose listing named no test is refused, with what its run said', () => {
        // Given - a listing run that named nothing, its body having thrown, and one that named a test

        // Then - the first is refused with its sentence and what the run said, the second kept
        expect(() => listedNames('held.spec.ts', [], 'error: the body broke')).toThrow(
            'refused: held.spec.ts declares no test: its body threw or declared none, and a cell suite that lists no name would pass having run nothing\nerror: the body broke',
        );
        expect(listedNames('held.spec.ts', ['held one'], '')).toStrictEqual(['held one']);
    });

    test('a cell passed when it ended 0 having run exactly one test, its skipped tests aside', () => {
        // Given - the reports of cells that ran none, one, one beside a skipped one, and two
        const one = '<testcase name="a"></testcase>';
        const skipped = '<testcase name="b"><skipped /></testcase>';

        // Then - only a cell that ended 0 with one test run passed
        expect([
            ranOnce(0, ''),
            ranOnce(0, one),
            ranOnce(0, `${one}${skipped}`),
            ranOnce(0, `${one}${one}`),
            ranOnce(1, one),
        ]).toStrictEqual([false, true, true, false, false]);
    });

    test('a contract suite of the tree that a run leaves out is named', () => {
        // Given - the tree's two contract suites, and a run under the folder of one
        const held = [
            'packages/core/a/keychain.spec.ts',
            'packages/test/specs/contract/kept.spec.ts',
        ];

        // Then - the one outside is named, and a run of the whole tree leaves none
        expect([
            unrun(held, ['packages/test/specs/contract/kept.spec.ts']),
            unrun(held, held),
        ]).toStrictEqual([['packages/core/a/keychain.spec.ts'], []]);
    });

    test('the specifications a test imports are read by the paths it names them with', () => {
        // Given - a test that imports a specification beside a helper

        // Then - the specification alone is read
        expect(
            specificationsOf(
                "import { ground } from '../__setup__/grounds.ts';\nimport { cli } from '../../fleet.specification.ts';\n",
            ),
        ).toStrictEqual(['../../fleet.specification.ts']);
        expect(
            specificationsOf('const said = "from \'../../fleet.specification.ts\'";\n'),
        ).toStrictEqual([]);
    });

    test('a test is asked for by its whole name, every sign of a pattern escaped', () => {
        // Given - a name that holds the signs of a pattern
        const asked = pattern('runner (bounded) exit 300 is refused? [yes] $HOME ^ |');

        // Then - the pattern matches that name alone
        expect(
            new RegExp(asked, 'u').test('runner (bounded) exit 300 is refused? [yes] $HOME ^ |'),
        ).toBe(true);
        expect(
            new RegExp(asked, 'u').test(
                'runner (bounded) exit 300 is refused? [yes] $HOME ^ | too',
            ),
        ).toBe(false);
    });

    test('the names of a suite are read from a listing run, and two alike or one with a control sign are refused', () => {
        // Given - the report of a listing run, with an inner describe, a sign escaped, a name declared twice, a tab

        // Then - each name is said as bun test joins it, and the others are refused
        expect(collected('runner.spec.ts', report('a child'))).toStrictEqual([
            'runner exit "300" <is> refused',
            'runner groups a signal ends them',
            'runner a child',
        ]);
        expect(() =>
            collected('runner.spec.ts', report('exit &quot;300&quot; &lt;is&gt; refused')),
        ).toThrow('refused: runner.spec.ts declares "runner exit "300" <is> refused" twice');
        expect(() => collected('runner.spec.ts', report('a&#9;tab'))).toThrow(
            String.raw`refused: runner.spec.ts names "runner a\ttab"`,
        );
    });

    test('a cell that failed on a full disk says the run shares one image, and a cell that failed otherwise does not', () => {
        // Given - a cell whose output says its disk was full, and one that failed an assertion
        const full = failure(
            'floods',
            { code: 1, stderr: 'ENOSPC: no space left on device, write', stdout: '' },
            0,
        );
        const plain = failure(
            'asserts',
            { code: 1, stderr: 'expect(received).toBe(expected)', stdout: '' },
            0,
        );

        // Then - only the first names the neighbour that may have filled the image
        expect([
            full.includes('a neighbour may have filled it'),
            plain.includes('neighbour'),
        ]).toStrictEqual([true, false]);
    });

    test('a cell that failed, or ran a neighbour too, is never reported as a test that passed', () => {
        // Given - the report of a cell that ran one test, of two that ran a neighbour too, and each ended 0 or 1
        const one =
            '<testsuites><testsuite name="a"><testcase name="testA: x" assertions="3" /></testsuite></testsuites>';
        const two = one.replace(
            '</testsuite>',
            '<testcase name="testB" assertions="1" /></testsuite>',
        );

        // Then - only the cell that ended 0 having run exactly one test is reported, with its own name
        expect([
            passedLine('a.spec.ts', { code: 0, junit: one }),
            passedLine('a.spec.ts', { code: 1, junit: one }),
            passedLine('a.spec.ts', { code: 0, junit: two }),
        ]).toStrictEqual([
            '<testcase name="testA: x" classname="" time="0" file="a.spec.ts" line="1" assertions="3" />',
            undefined,
            undefined,
        ]);
    });
});
