import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { unproved } from '../__setup__/unproved.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const built = mkdtempSync(join(tmpdir(), 'unproved-'));
const engine = '.artifacts/bun/engine';
const sealed = (
    /^SEALED = (?<flags>.+)$/mu.exec(readFileSync(join(tree, 'Makefile'), 'utf8'))?.groups?.flags ??
    ''
)
    .split(' ')
    .filter((flag) => flag !== '');
const unknown = [
    `refused: the metafile of ${engine} cannot be read, so whether a seam of a proof reached its build is unknown`,
];

afterAll(() => {
    rmSync(built, { force: true, recursive: true });
});

function metafile(inputs: readonly string[], output = './engine'): string {
    return JSON.stringify({
        inputs: Object.fromEntries(inputs.map((input) => [input, { bytes: 1 }])),
        outputs: { [output]: { bytes: 1 } },
    });
}

function build(
    entry: string,
    name: string,
): { readonly metafile: string; readonly program: string } {
    const program = join(built, name);
    const meta = join(built, `${name}.json`);
    const run = Bun.spawnSync(
        [
            process.execPath,
            'build',
            '--compile',
            ...sealed,
            `--metafile=${meta}`,
            `--outfile=${program}`,
            entry,
        ],
        { cwd: tree },
    );
    expect(run.exitCode).toBe(0);
    return { metafile: readFileSync(meta, 'utf8'), program };
}

describe('unproved', () => {
    test('passes a program built from product code alone', () => {
        // Given - a build that took the entry of the engine alone
        const meta = metafile(['apps/engine/engine.bin.ts']);

        // Then - nothing is refused
        expect(unproved(engine, meta)).toStrictEqual([]);
    });

    test('refuses a fake under a brick of the specs', () => {
        // Given - a build that took a fake system beside the entry
        const meta = metafile([
            'apps/engine/engine.bin.ts',
            'packages/core/engine/system/specs/fake/system.ts',
        ]);

        // Then - the fake is named as a seam of a proof
        expect(unproved(engine, meta)).toStrictEqual([
            `refused: ${engine} was built from packages/core/engine/system/specs/fake/system.ts, a seam of a proof, which no shipped program carries`,
        ]);
    });

    test('refuses a fake outside any specs folder', () => {
        // Given - a build that took a fake that sits under no specs folder
        const meta = metafile(['packages/core/kernel/fake/clock.ts']);

        // Then - it is refused all the same
        expect(unproved(engine, meta)).toStrictEqual([
            `refused: ${engine} was built from packages/core/kernel/fake/clock.ts, a seam of a proof, which no shipped program carries`,
        ]);
    });

    test('refuses the harness of a whole proof', () => {
        // Given - a build that took a program of a proof of the whole tree
        const meta = metafile(['specs/shipped/weight/__setup__/idle.ts']);

        // Then - the harness is refused
        expect(unproved(engine, meta)).toStrictEqual([
            `refused: ${engine} was built from specs/shipped/weight/__setup__/idle.ts, a seam of a proof, which no shipped program carries`,
        ]);
    });

    test('passes a name that only contains a seam word', () => {
        // Given - folders whose names hold a seam word without being one
        const meta = metafile(['packages/core/kernel/specsheet/fakery.ts']);

        // Then - nothing is refused
        expect(unproved(engine, meta)).toStrictEqual([]);
    });

    test('refuses an empty metafile', () => {
        // Given - a metafile with nothing in it
        const meta = '';

        // Then - what the build took is unknown, so it is refused
        expect(unproved(engine, meta)).toStrictEqual(unknown);
    });

    test('refuses a metafile that holds no inputs and outputs', () => {
        // Given - a metafile whose inputs are a list and whose outputs are missing
        const meta = '{"inputs":[]}';

        // Then - it is refused as unreadable
        expect(unproved(engine, meta)).toStrictEqual(unknown);
    });

    test('refuses a metafile with no input', () => {
        // Given - a metafile that names the program and no input
        const meta = metafile([]);

        // Then - a build from nothing is refused as unreadable
        expect(unproved(engine, meta)).toStrictEqual(unknown);
    });

    test('refuses the metafile of another program', () => {
        // Given - the metafile of the command line, read for the engine
        const meta = metafile(['apps/engine/engine.bin.ts'], './spwn');

        // Then - it is refused as unreadable
        expect(unproved(engine, meta)).toStrictEqual(unknown);
    });

    test('passes the engine as bun really built it', () => {
        // Given - the engine compiled by bun, with the metafile of that build
        const program = build('apps/engine/engine.bin.ts', 'engine');

        // Then - nothing is refused
        expect(unproved(program.program, program.metafile)).toStrictEqual([]);
    });

    test('refuses a program bun really built from a file of the specs', () => {
        // Given - a program compiled from the check itself, which sits under specs
        const program = build('specs/shipped/__setup__/unproved.ts', 'seamed');

        // Then - that file is named as a seam of a proof
        expect(unproved(program.program, program.metafile)).toStrictEqual([
            `refused: ${program.program} was built from specs/shipped/__setup__/unproved.ts, a seam of a proof, which no shipped program carries`,
        ]);
    });
});
