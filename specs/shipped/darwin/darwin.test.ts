import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const built = /^bun build --compile .*--outfile=(?<program>\S+) /u;

describe('darwin', () => {
    test('checks each program it builds at the line after the one that built it', () => {
        // Given - the recipe of make darwin, printed and not run
        const run = Bun.spawnSync(['make', '--no-print-directory', '-n', 'darwin', 'GUESTS='], {
            cwd: tree,
        });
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

    test('builds every program from a runtime struck of its switches, reading nothing of a working folder and leaving no module out', () => {
        // Given - the recipes that build a program, printed and not run
        const sealed =
            '--no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json';
        const lines = ['darwin', 'port-differential'].flatMap((target) =>
            Bun.spawnSync(['make', '--no-print-directory', '-n', target, 'GUESTS='], { cwd: tree })
                .stdout.toString()
                .split('\n')
                .filter((line) =>
                    /^bun (?:build|specs\/shipped\/__setup__\/strike\.ts) /u.test(line),
                ),
        );

        // Then - each folder's runtime is struck first, and each program is built from it with the four flags alone
        const folder = '.artifacts/bun/darwin-arm64';
        expect(lines).toStrictEqual([
            `bun specs/shipped/__setup__/strike.ts bun-darwin-arm64 ${folder}/runtime`,
            `bun build --compile ${sealed} --compile-executable-path=${folder}/runtime --target=bun-darwin-arm64 --metafile=${folder}/engine.json --outfile=${folder}/engine app/engine/engine.bin.ts`,
            `bun build --compile ${sealed} --compile-executable-path=${folder}/runtime --target=bun-darwin-arm64 --metafile=${folder}/spwn.json --outfile=${folder}/spwn app/cli/spwn.bin.ts`,
            'bun specs/shipped/__setup__/strike.ts host .artifacts/port/runtime',
            `bun build --compile ${sealed} --compile-executable-path=.artifacts/port/runtime --outfile=.artifacts/port/engine app/engine/engine.bin.ts`,
        ]);
    });
});
