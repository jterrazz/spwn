import { version } from '@spwn/core/kernel/configuration/place';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const built = /^bun build --compile .*--outfile=(?<program>\S+) /u;

// value: the recipe of a target, printed and not run, line by line, with the variables given.
function recipe(target: string, ...variables: readonly string[]): readonly string[] {
    const run = Bun.spawnSync(['make', '--no-print-directory', '-n', target, ...variables], {
        cwd: tree,
    });
    expect(run.exitCode).toBe(0);
    return run.stdout.toString().split('\n');
}

describe('guests', () => {
    // invariant: each guest's program is the command line built for the system of a guest and the arm64 of Apple
    // silicon, from a runtime struck of its switches, checked at the line after its build, then laid beside the sum of
    // its bytes and compressed, which the engine holds it to before it ships it.
    test('testEveryBuildOfTheMakefileChecksWhatItBuilt: make guest-programs', () => {
        // Given - the recipe of make guest-programs
        const lines = recipe('guest-programs');
        const programs = lines.flatMap((line, at) => {
            const program = built.exec(line)?.groups?.program;
            return program === undefined ? [] : [{ next: lines.slice(at + 1, at + 3), program }];
        });

        // Then - it builds the command line for each guest's system, checks it, then packs it beside its sum
        expect(programs).toStrictEqual(
            ['linux-arm64', 'darwin-arm64'].map((system) => ({
                next: [
                    `bun specs/shipped/__setup__/check.ts .artifacts/guests/${system}/spwn .artifacts/guests/${system}/spwn.json`,
                    `bun specs/shipped/__setup__/packed.ts .artifacts/guests/${system}/spwn .artifacts/guests/${system}`,
                ],
                program: `.artifacts/guests/${system}/spwn`,
            })),
        );
        expect(lines.filter((line) => line.startsWith('bun build '))).toStrictEqual(
            ['linux-arm64', 'darwin-arm64'].map(
                (system) =>
                    `bun build --compile --no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json --compile-executable-path=.artifacts/guests/${system}/runtime --target=bun-${system} --metafile=.artifacts/guests/${system}/spwn.json --outfile=.artifacts/guests/${system}/spwn app/cli/spwn.bin.ts`,
            ),
        );
    });

    test("the program a guest runs answers its hello, `--version`, with this build's version alone", () => {
        // Given - the command line run as a machine's engine asks it, with no home and nothing else
        const run = Bun.spawnSync([process.execPath, 'app/cli/spwn.bin.ts', '--version'], {
            cwd: tree,
            env: { PATH: '/usr/bin:/bin' },
        });

        // Then - it prints the version on one line, says nothing else, and exits 0
        expect({
            exitCode: run.exitCode,
            said: run.stderr.toString(),
            told: run.stdout.toString(),
        }).toStrictEqual({ exitCode: 0, said: '', told: `${version}\n` });
    });

    test('the engine make darwin builds embeds the guest programs packed beside their sums, and the command line none', () => {
        // Given - the recipe of make darwin, with two packed programs and their sums laid
        const lines = recipe(
            'darwin',
            'GUESTS=.artifacts/guests/linux-arm64.zst .artifacts/guests/linux-arm64.sha256',
        );
        const builds = lines.filter((line) => line.startsWith('bun build '));

        // Then - the engine's build names them as files it embeds by their own names, and the command line's does not
        expect(builds.map((line) => built.exec(line)?.groups?.program)).toStrictEqual([
            '.artifacts/bun/darwin-arm64/engine',
            '.artifacts/bun/darwin-arm64/spwn',
        ]);
        expect(builds[0]).toEndWith(
            ' app/engine/engine.bin.ts --asset-naming=[name].[ext] --loader=.zst:file --loader=.sha256:file .artifacts/guests/linux-arm64.zst .artifacts/guests/linux-arm64.sha256',
        );
        expect(builds[1]).toEndWith(' app/cli/spwn.bin.ts');
    });
});
