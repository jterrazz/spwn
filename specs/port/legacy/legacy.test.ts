import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const legacy = '__legacy__/go/';
const made: string[] = [];

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

// value: a folder of its own holding each file given, by its path from the folder.
function folder(files: Readonly<Record<string, string>>): string {
    const at = mkdtempSync(join(tmpdir(), 'legacy-'));
    made.push(at);
    for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(at, path)), { recursive: true });
        writeFileSync(join(at, path), text);
    }
    return at;
}

// value: `make oracle-back` of this Makefile, run in another folder as its root.
function back(root: string): { code: number; err: string } {
    const run = Bun.spawnSync(
        ['make', '--no-print-directory', '-f', join(tree, 'Makefile'), '-C', root, 'oracle-back'],
        { cwd: root },
    );
    return { code: run.exitCode, err: run.stderr.toString() };
}

// value: a recipe of the Makefile printed and not run, with its exit code and what it wrote to each stream.
function printed(...words: readonly string[]): {
    code: number;
    err: string;
    lines: readonly string[];
} {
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
    test.each(['frozen', 'built', 'record'])(
        'the differential given ORACLE=%s cleans the paths it shares under __legacy__/go alone',
        (word) => {
            // Given - the recipe of make port-differential, printed and not run, with the word that says how the oracle is had
            const run = printed('port-differential', `ORACLE=${word}`);
            const paths = cleaned(run.lines);

            // Then - it cleans once, names its paths, and each one is under the oracle's module
            expect(run.code).toBe(0);
            expect(paths).toHaveLength(1);
            expect(paths[0]?.length ?? 0).toBeGreaterThan(0);
            expect(
                paths[0]?.filter((path) => !path.startsWith(legacy) || path.includes('..')),
            ).toStrictEqual([]);
        },
    );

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
        expect(run.err).toContain(
            'refused: no path to share was read from __legacy__/go/.gitignore',
        );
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

    test('the data of specs/systems the Go embeds is copied from the package that owns it, to the path the Go reads', () => {
        // Given - the recipe of make oracle-shared, printed
        const run = printed('oracle-shared');
        const copy = run.lines.find((line) => line.includes('cp -R')) ?? '';

        // Then - the cases, the rows and the pending list come from packages/test/systems, each to its own path under the oracle
        expect(run.code).toBe(0);
        expect(
            [
                'cp -R packages/test/systems/programs __legacy__/go/specs/systems/',
                'cp -R packages/test/systems/attested __legacy__/go/specs/systems/',
                'cp -R packages/test/systems/pending.txt __legacy__/go/specs/systems/',
                'cp -R store/agents __legacy__/go/store/',
            ].filter((one) => !copy.includes(one)),
        ).toStrictEqual([]);
        expect(copy).not.toContain('cp -R specs/systems');
    });

    test('what a real run left under __legacy__/go is the package data again, the files it removed removed', () => {
        // Given - a root whose copy under the oracle a run changed: rows rewritten, written and removed, a case removed
        const root = folder({
            '__legacy__/go/specs/systems/attested/kept.json': 'after\n',
            '__legacy__/go/specs/systems/attested/written.json': 'new\n',
            '__legacy__/go/specs/systems/pending.txt': 'one\n',
            '__legacy__/go/specs/systems/programs/ssh/case.yaml': 'kept\n',
            '__legacy__/go/specs/systems/programs/ssh/ssh.go': 'package ssh\n',
            'packages/test/systems/attested/kept.json': 'before\n',
            'packages/test/systems/attested/removed.json': 'old\n',
            'packages/test/systems/pending.txt': 'one\ntwo\n',
            'packages/test/systems/programs/ssh/case.yaml': 'kept\n',
            'packages/test/systems/programs/ssh/gone.yaml': 'old\n',
        });

        // When - the run's data is written back
        const run = back(root);
        const at = (path: string): string | undefined =>
            existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined;

        // Then - the root holds what the run left, and nothing it removed, and still no Go
        expect(run.code).toBe(0);
        expect(
            [
                'packages/test/systems/attested/kept.json',
                'packages/test/systems/attested/written.json',
                'packages/test/systems/attested/removed.json',
                'packages/test/systems/pending.txt',
                'packages/test/systems/programs/ssh/case.yaml',
                'packages/test/systems/programs/ssh/gone.yaml',
                'packages/test/systems/programs/ssh/ssh.go',
            ].map((path) => [path, at(path)]),
        ).toStrictEqual([
            ['packages/test/systems/attested/kept.json', 'after\n'],
            ['packages/test/systems/attested/written.json', 'new\n'],
            ['packages/test/systems/attested/removed.json', undefined],
            ['packages/test/systems/pending.txt', 'one\n'],
            ['packages/test/systems/programs/ssh/case.yaml', 'kept\n'],
            ['packages/test/systems/programs/ssh/gone.yaml', undefined],
            ['packages/test/systems/programs/ssh/ssh.go', undefined],
        ]);
    });

    test('a copy under __legacy__/go that holds no rows is refused before the root loses anything', () => {
        // Given - a root whose copy under the oracle was never made
        const root = folder({
            '__legacy__/go/specs/systems/programs/ssh/ssh.go': 'package ssh\n',
            'packages/test/systems/attested/kept.json': 'before\n',
        });

        // When - the run's data is written back
        const run = back(root);

        // Then - make refuses it in one sentence, and the package keeps its rows
        expect(run.code).toBe(2);
        expect(run.err).toContain(
            'holds no copy of the rows, so no run left anything to write back',
        );
        expect(readFileSync(join(root, 'packages/test/systems/attested/kept.json'), 'utf8')).toBe(
            'before\n',
        );
    });
});
