import { version } from '@spwn/core/kernel/configuration/place';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const packer = fileURLToPath(new URL('../__setup__/packed.ts', import.meta.url));
const built = /^bun build --compile .*--outfile=(?<program>\S+) /u;
const packs = '.artifacts/guest-programs';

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

        // Then - it strikes each guest's runtime, builds the command line from it, checks it, then packs it beside its sum
        expect(programs).toStrictEqual(
            ['linux-arm64', 'darwin-arm64'].map((system) => ({
                next: [
                    `bun specs/shipped/__setup__/check.ts ${packs}/${system}/spwn ${packs}/${system}/spwn.json`,
                    `bun specs/shipped/__setup__/packed.ts ${packs}/${system}/spwn ${packs}/${system}`,
                ],
                program: `${packs}/${system}/spwn`,
            })),
        );
        expect(
            lines.filter((line) =>
                /^bun (?:build|specs\/shipped\/__setup__\/strike\.ts) /u.test(line),
            ),
        ).toStrictEqual(
            ['linux-arm64', 'darwin-arm64'].flatMap((system) => [
                `bun specs/shipped/__setup__/strike.ts bun-${system} ${packs}/${system}/runtime`,
                `bun build --compile --no-compile-autoload-bunfig --no-compile-autoload-dotenv --no-compile-autoload-tsconfig --no-compile-autoload-package-json --define 'SPWN_CHANNEL="next"' --compile-executable-path=${packs}/${system}/runtime --target=bun-${system} --metafile=${packs}/${system}/spwn.json --outfile=${packs}/${system}/spwn app/cli/spwn.bin.ts`,
            ]),
        );
    });

    // invariant: the packs are laid in a folder of their own, never in the oracle's `.artifacts/guests`, where `make
    // guests` writes a file under each name a pack would make a folder of.
    test("make guest-programs writes nothing where the oracle's make guests writes its programs", () => {
        // Given - the recipes of both, printed and not run
        const ours = recipe('guest-programs').join('\n');

        // Then - the oracle's folder is named by its own recipe alone
        expect(recipe('guests').join('\n')).toContain('/.artifacts/guests/linux-arm64 ');
        expect(ours).not.toContain('.artifacts/guests/');
        expect(ours).not.toMatch(/\.artifacts\/guests(?:\s|$)/u);
    });

    test('the guests the engine embeds are never read from the environment', () => {
        // Given - the recipe of make darwin run with GUESTS in its environment, naming a file of the system
        const run = Bun.spawnSync(['make', '--no-print-directory', '-n', 'darwin'], {
            cwd: tree,
            env: { GUESTS: '/etc/hosts', PATH: '/usr/bin:/bin' },
        });

        // Then - the engine's build embeds no file the environment named
        expect(run.exitCode).toBe(0);
        expect(run.stdout.toString()).not.toContain('/etc/hosts');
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

    test('the pack lays the program compressed beside the sum of its own bytes, and refuses a program not there', () => {
        // Given - a program of the proof, and where its pack is laid
        const folder = mkdtempSync(join(tmpdir(), 'packed-'));
        const program = join(folder, 'spwn');
        writeFileSync(program, 'a guest program');

        // When - it is packed, then a program not there is
        const packing = (from: string): number =>
            Bun.spawnSync([process.execPath, packer, from, join(folder, 'linux-arm64')], {
                env: {},
            }).exitCode;
        const [packedOne, missing] = [packing(program), packing(join(folder, 'gone'))];

        // Then - the compressed program unpacks to its bytes, the sum is theirs, and the missing one is refused
        const unpackedOne = Bun.zstdDecompressSync(
            readFileSync(join(folder, 'linux-arm64.program.zst')),
        );
        expect({
            missing,
            packedOne,
            sum: readFileSync(join(folder, 'linux-arm64.sha256'), 'utf8'),
            unpackedOne: new TextDecoder().decode(unpackedOne),
        }).toStrictEqual({
            missing: 1,
            packedOne: 0,
            sum: `${createHash('sha256').update('a guest program').digest('hex')}\n`,
            unpackedOne: 'a guest program',
        });
        rmSync(folder, { force: true, recursive: true });
    });

    test('the engine make darwin builds embeds the guest programs packed beside their sums, and the command line none', () => {
        // Given - the recipe of make darwin, with two packed programs and their sums laid
        const lines = recipe(
            'darwin',
            `GUESTS=${packs}/linux-arm64.program.zst ${packs}/linux-arm64.sha256`,
        );
        const builds = lines.filter((line) => line.startsWith('bun build '));

        // Then - the engine's build names them as files it embeds by their own names, and the command line's does not
        expect(builds.map((line) => built.exec(line)?.groups?.program)).toStrictEqual([
            '.artifacts/bun/darwin-arm64/engine',
            '.artifacts/bun/darwin-arm64/spwn',
        ]);
        expect(builds[0]).toEndWith(
            ` app/engine/engine.bin.ts --asset-naming=[name].[ext] ${packs}/linux-arm64.program.zst ${packs}/linux-arm64.sha256`,
        );
        expect(builds[1]).toEndWith(' app/cli/spwn.bin.ts');
    });
});
