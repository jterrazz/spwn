import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const built = /^bun build --compile .*--outfile=(?<program>\S+) /u;

describe('darwin', () => {
    test('checks each program it builds at the line after the one that built it', () => {
        // Given - the recipe of make darwin, printed and not run
        const run = Bun.spawnSync(['make', '--no-print-directory', '-n', 'darwin'], { cwd: tree });
        const lines = run.stdout.toString().split('\n');
        const programs = lines.flatMap((line, at) => {
            const program = built.exec(line)?.groups?.program;
            return program === undefined ? [] : [{ next: lines[at + 1], program }];
        });

        // Then - it builds the two programs, and the check of each follows its build
        expect(run.exitCode).toBe(0);
        expect(programs.map(({ program }) => program)).toStrictEqual([
            '.artifacts/bun/darwin-arm64/engine',
            '.artifacts/bun/darwin-arm64/spwn',
        ]);
        expect(programs.map(({ next }) => next)).toStrictEqual(
            programs.map(
                ({ program }) => `bun specs/shipped/__setup__/check.ts ${program} ${program}.json`,
            ),
        );
    });
});
