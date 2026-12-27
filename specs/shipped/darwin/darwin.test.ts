import { fileURLToPath } from 'node:url';

import { linesOf } from '../__setup__/built.ts';
import { named } from '../__setup__/words.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const built = /^\S+ build --compile .*--outfile=(?<program>\S+) /u;

describe('darwin', () => {
    test.each(['release', 'next'])(
        '%s CLI reports the app tag only on tagged builds',
        (channel) => {
            // Given - the CLI with the build definitions used by this channel
            const versionOf = (ref: string) => {
                const run = Bun.spawnSync(
                    [
                        'make',
                        '-s',
                        '-f',
                        'Makefile',
                        '-f',
                        '-',
                        'version-proof',
                        `CHANNEL=${channel}`,
                    ],
                    {
                        cwd: tree,
                        env: {
                            BUN_RUNTIME_TRANSPILER_CACHE_PATH: '0',
                            GITHUB_REF: ref,
                            PATH: process.env.PATH,
                        },
                        stdin: Buffer.from(
                            'version-proof:\n\tbun $(BAKED) $(BUILT) apps/cli/spwn.bin.ts --version --json\n',
                        ),
                    },
                );
                expect(run.exitCode).toBe(0);
                return run.stdout.toString();
            };

            // Then - a tagged build matches the app version and a branch build stays dev
            expect(versionOf('refs/tags/v1.2.3-rc.1')).toContain('"version":"1.2.3-rc.1"');
            expect(versionOf('refs/heads/main')).toContain('"version":"dev"');
        },
    );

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
            programs.map(({ program }) => linesOf(tree, program, '', 'darwin-arm64')[1]),
        );
    });

    // invariant: the door the engine embeds is signed by the engine's own identity before the engine is built from it,
    // its sum written again, and the identity both are signed by is read the one same way.
    test('signs the door the engine embeds by the identity of the engine, before the engine is built', () => {
        // Given - the recipe of make darwin, printed and not run
        const run = Bun.spawnSync(['make', '--no-print-directory', '-n', 'darwin', 'GUESTS='], {
            cwd: tree,
        });
        const lines = run.stdout.toString().split('\n');
        const door = lines.findIndex((line) => line.includes('--identifier "$SPWN_ID.door"'));
        const engine = lines.findIndex((line) =>
            line.includes('--outfile=.artifacts/bun/darwin-arm64/engine '),
        );
        const signedEngine = lines.findIndex((line) =>
            line.includes('--identifier "$SPWN_ID.engine"'),
        );
        const copied = lines.findLastIndex(
            (line) => line.endsWith(' .artifacts/door/darwin-arm64.door') && line.startsWith('cp '),
        );
        const identityOf = (at: number): string =>
            (lines[at] ?? '')
                .replace(`${named('next')} || exit 2; `, '')
                .split('; if [ -n "$identity" ]')[0] ?? '';

        // Then - the door is signed after its copy, before the engine is built, by the engine's identity, its sum anew
        expect(run.exitCode).toBe(0);
        expect([door > copied, door < engine, copied !== -1]).toStrictEqual([true, true, true]);
        expect(lines[door]).toContain('--options runtime .artifacts/door/darwin-arm64.door && ');
        expect(lines[door]).toContain('> .artifacts/door/darwin-arm64.door.sha256');
        expect([
            signedEngine > engine,
            identityOf(door) === identityOf(signedEngine),
            identityOf(door).startsWith('identity="$SPWN_SIGNING_IDENTITY"'),
            ...[door, signedEngine].map(
                (at) => /-s \S+ --identifier \S+/u.exec(lines[at] ?? '')?.[0],
            ),
        ]).toStrictEqual([
            true,
            true,
            true,
            '-s "$identity" --identifier "$SPWN_ID.door"',
            '-s "$identity" --identifier "$SPWN_ID.engine"',
        ]);
    });

    test('builds every program from a runtime struck of its switches, reading nothing of a working folder and leaving no module out', () => {
        // Given - the recipes that build a program, printed and not run
        const lines = ['darwin', 'host-engine'].flatMap((target) =>
            Bun.spawnSync(['make', '--no-print-directory', '-n', target, 'GUESTS='], { cwd: tree })
                .stdout.toString()
                .split('\n')
                .filter((line) =>
                    /^\S+ (?:build|specs\/shipped\/__setup__\/(?:strike|check)\.ts) /u.test(line),
                ),
        );

        // Then - each folder's runtime is struck first, and each program is built from it with the five flags and its channel alone, then checked
        const folder = '.artifacts/bun/darwin-arm64';
        expect(lines).toStrictEqual([
            `bun specs/shipped/__setup__/strike.ts bun-darwin-arm64 ${folder}/runtime`,
            ...linesOf(tree, `${folder}/engine`, 'apps/engine/engine.bin.ts', 'darwin-arm64'),
            ...linesOf(tree, `${folder}/spwn`, 'apps/cli/spwn.bin.ts', 'darwin-arm64'),
            'bun specs/shipped/__setup__/strike.ts host .artifacts/host/runtime',
            ...linesOf(tree, '.artifacts/host/engine', 'apps/engine/engine.bin.ts'),
        ]);
    });
});
