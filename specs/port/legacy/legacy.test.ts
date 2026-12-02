import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const legacy = '__legacy__/go/';

// value: a recipe of the Makefile printed and not run, with its exit code and what it wrote to each stream.
function printed(...words: readonly string[]): { code: number; err: string; lines: readonly string[] } {
    const run = Bun.spawnSync(['make', '--no-print-directory', '-n', ...words], { cwd: tree });
    return {
        code: run.exitCode,
        err: run.stderr.toString(),
        lines: run.stdout.toString().split('\n'),
    };
}

// value: each path a printed `git clean` names after its `--`, one list a line that cleans.
function cleaned(lines: readonly string[]): readonly (readonly string[])[] {
    return lines
        .filter((line) => line.startsWith('git clean'))
        .map((line) => (line.split(' -- ')[1] ?? '').split(' ').filter((path) => path !== ''));
}

describe('legacy', () => {
    test('the differential cleans the paths it shares under __legacy__/go alone, whichever ORACLE it is given', () => {
        for (const word of ['frozen', 'built', 'record']) {
            // Given - the recipe of make port-differential, printed and not run, with the word that says how the oracle is had
            const run = printed('port-differential', `ORACLE=${word}`);
            const paths = cleaned(run.lines);

            // Then - it cleans once, names its paths, and each one is under the oracle's module
            expect(run.code).toBe(0);
            expect(paths).toHaveLength(1);
            expect(paths[0]?.length ?? 0).toBeGreaterThan(0);
            expect(paths[0]?.filter((path) => !path.startsWith(legacy) || path.includes('..'))).toStrictEqual([]);
        }
    });

    test('the path of the oracle given to make moves nothing it cleans', () => {
        // Given - the recipe of make oracle-shared, printed with the root given as the oracle's module
        const run = printed('oracle-shared', 'LEGACY_GO=.');
        const paths = cleaned(run.lines);

        // Then - each path it cleans is still under __legacy__/go
        expect(run.code).toBe(0);
        expect(paths).toHaveLength(1);
        expect(paths[0]?.filter((path) => !path.startsWith(legacy))).toStrictEqual([]);
    });

    test('a list of shared paths read empty is refused before git runs', () => {
        // Given - the recipe of make oracle-shared, printed with no path to share
        const run = printed('oracle-shared', 'SHARED=');

        // Then - make refuses it in one sentence and prints no clean
        expect(run.code).toBe(2);
        expect(run.err).toContain('refused: no path to share was read from __legacy__/go/.gitignore');
        expect(cleaned(run.lines)).toStrictEqual([]);
    });

    test('a shared path that climbs out of __legacy__/go is refused before git runs', () => {
        // Given - the recipe of make oracle-shared, printed with a path that climbs to the root
        const run = printed('oracle-shared', 'SHARED=../../node_modules');

        // Then - make refuses it in one sentence and prints no clean
        expect(run.code).toBe(2);
        expect(run.err).toContain('refused: a path to share climbs out of __legacy__/go');
        expect(cleaned(run.lines)).toStrictEqual([]);
    });
});
