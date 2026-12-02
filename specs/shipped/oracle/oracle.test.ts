import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const built = /\bgo build (?:.* )?-o (?<program>\S+) /u;

// value: the check the desktop's builds run on the engine before they bundle it, from the root of the tree.
const unproved = 'app/desktop/specs/bench/unproved.sh';

describe('oracle', () => {
    // invariant: each target of the Makefile that builds the oracle's program, the specimen and every guest's own
    // program, runs the check on each program at the line after the one that built it, before anything else reads it.
    test.each(['build', 'guests', 'skeleton-build'])(
        'testEveryBuildOfTheMakefileChecksWhatItBuilt: make %s',
        (target) => {
            // Given - the recipe of the target, printed and not run
            const run = Bun.spawnSync(['make', '--no-print-directory', '-n', target], {
                cwd: tree,
            });
            const lines = run.stdout.toString().split('\n');
            const programs = lines.flatMap((line, at) => {
                const program = built.exec(line)?.groups?.program;
                return program === undefined ? [] : [{ next: lines[at + 1], program }];
            });

            // Then - it builds a program, and the check of each follows its build
            expect(run.exitCode).toBe(0);
            expect(programs.length).toBeGreaterThan(0);
            expect(programs.map(({ next }) => next)).toStrictEqual(
                programs.map(({ program }) => `sh ${unproved} ${program}`),
            );
        },
    );
});
