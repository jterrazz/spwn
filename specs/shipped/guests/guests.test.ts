import { version } from '@spwn/core/kernel/configuration/place';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { linesOf } from '../__setup__/built.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const packer = fileURLToPath(new URL('../__setup__/packed.ts', import.meta.url));
const built = /^\S+ build --compile .*--outfile=(?<program>\S+) /u;
const packs = '.artifacts/guest-programs';

// value: the recipe of a target, printed and not run, line by line, with the variables given.
function recipe(target: string, ...variables: readonly string[]): readonly string[] {
    const run = Bun.spawnSync(['make', '--no-print-directory', '-n', target, ...variables], {
        cwd: tree,
    });
    expect(run.exitCode).toBe(0);
    return run.stdout.toString().split('\n');
}

type System = 'darwin-arm64' | 'linux-arm64';

// value: the lines of make guest-programs that build, check, pack or hand over a program, as a system reads them.
function steps(host: System): readonly string[] {
    return recipe('guest-programs', `HOST_DOOR=${host}`).filter((line) =>
        /^\S+ (?:build|specs\/shipped\/__setup__\/(?:strike|check|packed|handed)\.ts) /u.test(line),
    );
}

// value: the lines that strike, build, check and pack the program of a system on a host.
function own(system: System, host: System): readonly string[] {
    const program = `${packs}/${system}/spwn`;
    return [
        `bun specs/shipped/__setup__/strike.ts bun-${system} ${packs}/${system}/runtime`,
        ...linesOf(tree, program, 'apps/cli/spwn.bin.ts', { host, system }),
        `bun specs/shipped/__setup__/packed.ts ${program} ${packs}/${system}`,
    ];
}

function hand(act: string): string {
    return `bun specs/shipped/__setup__/handed.ts ${act} .artifacts/door/shipped/guest/next next ${packs}/linux-arm64/spwn`;
}

describe('guests', () => {
    // invariant: a guest's program that ships is built on its own system, from a runtime struck of its switches, compiled
    // ahead and checked with the report of what was taken out, then packed: Linux leaves its own to a Mac, which builds
    // no program for Linux, takes that one and checks it again before it packs it.
    test('testEveryBuildOfTheMakefileChecksWhatItBuilt: make guest-programs on Linux and on a Mac', () => {
        // Given - the recipe of make guest-programs as each system reads it
        const [linux, mac] = [steps('linux-arm64'), steps('darwin-arm64')];

        // Then - Linux builds, checks, packs and leaves its own, and a Mac takes it, checks it and packs it
        expect(linux).toStrictEqual([
            ...own('linux-arm64', 'linux-arm64'),
            hand('lay'),
            ...own('darwin-arm64', 'linux-arm64'),
        ]);
        expect(mac).toStrictEqual([
            hand('take'),
            ...own('linux-arm64', 'linux-arm64').slice(2),
            ...own('darwin-arm64', 'darwin-arm64'),
        ]);
        expect(mac[1]).toEndWith('/spwn.trim');
    });

    // invariant: a program is built by a recipe of the Makefile alone, each with its check at the next line, so none ships
    // by a path that skips it: a script or a workflow only calls make, and hands a Mac the program of both channels.
    test('every build of a program in the Makefile is followed by its check, and no script or workflow builds one itself', () => {
        // Given - the Makefile, the scripts of an app, those of a release, and the workflows
        const lines = readFileSync(join(tree, 'Makefile'), 'utf8').split('\n');
        const builds = lines.flatMap((line, at) => (/ build --compile /u.test(line) ? [at] : []));
        const callers = [
            'apps/desktop/specs/bench',
            '.github/release',
            '.github/workflows',
        ].flatMap((folder) =>
            readdirSync(join(tree, folder))
                .filter((name) => /\.(?:sh|yaml)$/u.test(name))
                .map((name) => readFileSync(join(tree, folder, name), 'utf8')),
        );
        const handing = callers.filter((text) => text.includes('name: linux-door'));

        // Then - both builds are checked, no caller compiles, and each workflow that hands the door hands both programs
        expect(builds.map((at) => /^\t?\$\(SHIPPED\) /u.test(lines[at + 1] ?? ''))).toStrictEqual([
            true,
            true,
        ]);
        expect(callers.filter((text) => text.includes('--compile'))).toStrictEqual([]);
        expect(
            handing.map((text) =>
                ['next', 'release'].filter((channel) =>
                    new RegExp(
                        String.raw`make (?:\S+ )*guest-programs CHANNEL=${channel}\n`,
                        'u',
                    ).test(text),
                ),
            ),
        ).toStrictEqual([
            ['next', 'release'],
            ['next', 'release'],
        ]);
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
        const run = Bun.spawnSync([process.execPath, 'apps/cli/spwn.bin.ts', '--version'], {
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
            }).exitCode ?? -1;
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
        const builds = lines.filter((line) => built.test(line));

        // Then - the engine's build names them as files it embeds by their own names, and the command line's does not
        expect(builds.map((line) => built.exec(line)?.groups?.program)).toStrictEqual([
            '.artifacts/bun/darwin-arm64/engine',
            '.artifacts/bun/darwin-arm64/spwn',
        ]);
        expect(builds[0]).toContain(
            ` apps/engine/engine.bin.ts --asset-naming=[name].[ext] --loader=.zst:file --loader=.sha256:file ${packs}/linux-arm64.program.zst ${packs}/linux-arm64.sha256`,
        );
        expect(builds[1]).toBe(
            linesOf(
                tree,
                '.artifacts/bun/darwin-arm64/spwn',
                'apps/cli/spwn.bin.ts',
                'darwin-arm64',
            )[0],
        );
    });
});
