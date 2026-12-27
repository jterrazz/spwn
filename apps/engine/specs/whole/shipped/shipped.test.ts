import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { inTree } from '../__setup__/homes.ts';

const tree = fileURLToPath(new URL('../../../../../', import.meta.url));
const built = mkdtempSync(join(tmpdir(), 'shipped-'));
const host = `bun-${process.platform}-${process.arch}`;
const check = 'specs/shipped/__setup__/check.ts';
const sealed = (
    /^SEALED = (?<flags>.+)$/mu.exec(readFileSync(join(tree, 'Makefile'), 'utf8'))?.groups?.flags ??
    ''
)
    .split(' ')
    .filter((flag) => flag !== '');

afterAll(() => {
    rmSync(built, { force: true, recursive: true });
});

// value: a program of the tree built as the Makefile builds one to ship, from the source given, over a runtime struck
// of its switches or the Bun of the proof as it is: its file and the bundler's metafile beside it.
function shipping(
    source: string,
    name: string,
    struck: boolean,
): { readonly built: number; readonly program: string } {
    const runtime = join(built, `${name}-runtime`);
    const striking = struck
        ? inTree(['bun', 'specs/shipped/__setup__/strike.ts', host, runtime]).exit
        : 0;
    const program = join(built, name);
    const run = inTree([
        'bun',
        'build',
        '--compile',
        ...sealed,
        ...(struck ? [`--compile-executable-path=${runtime}`] : []),
        `--target=${host}`,
        `--metafile=${program}.json`,
        `--outfile=${program}`,
        source,
    ]);
    return { built: striking + run.exit, program };
}

// value: what the check the builds run said of a program and the metafile given.
function checked(program: string, metafile = `${program}.json`): readonly [number, string, string] {
    const run = inTree(['bun', check, program, metafile], {});
    return [run.exit, run.stdout, run.stderr];
}

describe('shipped', () => {
    // invariant: an engine is shipped only when no seam of a proof reached its build: one built from a file of the
    // proofs, or over a runtime that still reads a switch of Bun, is refused in one sentence; one built as the Makefile
    // builds it passes in silence.
    test('testAShippedEngineCarriesNoSeamOfAProof: built from a file of the proofs or over a runtime not struck is refused, built as it ships passes', () => {
        // Given - the engine built as it ships, a program built from a file of the proofs, and the engine over Bun as it is
        const builds = [
            shipping('apps/engine/engine.bin.ts', 'engine', true),
            shipping('apps/engine/specs/whole/__setup__/apart.ts', 'seamed', true),
            shipping('apps/engine/engine.bin.ts', 'unstruck', false),
        ];
        const [engine = '', seamed = '', unstruck = ''] = builds.map(({ program }) => program);

        // When - the check reads each
        const [plain, seam, switches] = [checked(engine), checked(seamed), checked(unstruck)];

        // Then - each was built, the engine passes in silence, the seam is named, and the switch is refused
        expect(builds.map(({ built: exit }) => exit)).toStrictEqual([0, 0, 0]);
        expect([plain, seam]).toStrictEqual([
            [0, '', ''],
            [
                1,
                '',
                `refused: ${seamed} was built from apps/engine/specs/whole/__setup__/apart.ts, a seam of a proof, which no shipped program carries\n`,
            ],
        ]);
        expect([switches[0], switches[1]]).toStrictEqual([1, '']);
        expect(switches[2]).toStartWith(`refused: ${unstruck} names `);
    }, 180_000);

    // invariant: each target of the Makefile that builds a program to ship, the engine and the command line for macOS
    // and every guest's own program, runs the check on each program at the line after the one that built it, with the
    // metafile of that build, before anything else reads it.
    test.each(['darwin', 'guest-programs'])(
        'testEveryBuildOfTheMakefileChecksWhatItBuilt: make %s',
        (target) => {
            // Given - the recipe of the target, printed and not run
            const run = inTree(['make', '--no-print-directory', '-n', target]);
            const lines = run.stdout.split('\n');
            const programs = lines.flatMap((line, at) => {
                const program = /^\S+ build --compile .*--outfile=(?<program>\S+) /u.exec(line)
                    ?.groups?.program;
                const report = line.includes(' --aot ') ? ` ${program}.trim` : '';
                return program === undefined
                    ? []
                    : [{ next: lines[at + 1] ?? '', program, report }];
            });

            // Then - it builds a program, and the check of each, with its metafile, follows its build
            expect(run.exit).toBe(0);
            expect(programs.length).toBeGreaterThan(0);
            expect(programs.map(({ next }) => next)).toStrictEqual(
                programs.map(
                    ({ program, report }) => `bun ${check} ${program} ${program}.json${report}`,
                ),
            );
        },
    );

    // invariant: the check never passes a program it could not read: one whose metafile is not there, or is the
    // metafile of another program, is refused in one sentence, since what it could not read holds no seam to find.
    test('testAnEngineTheCheckCannotReadIsRefused: a program with no metafile, or the metafile of another, is refused', () => {
        // Given - a file that is no program the bundler built, and the metafile of another program
        const engine = join(built, 'spwn-next');
        writeFileSync(engine, '#!/bin/sh\n', { mode: 0o755 });
        const other = join(built, 'other.json');
        writeFileSync(
            other,
            JSON.stringify({
                inputs: { 'apps/engine/engine.bin.ts': { bytes: 1 } },
                outputs: { './other': { bytes: 1 } },
            }),
        );
        const unknown = `refused: the metafile of ${engine} cannot be read, so whether a seam of a proof reached its build is unknown\n`;

        // When - the check reads it with each
        const said = [checked(engine, join(built, 'gone.json')), checked(engine, other)];

        // Then - both are refused in that one sentence
        expect(said).toStrictEqual([
            [1, '', unknown],
            [1, '', unknown],
        ]);
    });
});
