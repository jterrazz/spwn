import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { open, struck } from '../__setup__/struck.ts';

const strike = fileURLToPath(new URL('../__setup__/strike.ts', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'strike-'));

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const text = (held: Uint8Array): string => new TextDecoder().decode(held);

describe('strike', () => {
    test('strikes every place a runtime names a switch, and nothing else', () => {
        // Given - a runtime that names each switch, one twice, one as the start of a longer name, beside a name that is none
        const runtime = bytes(
            'aBUN_BE_BUNb BUN_OPTIONS BUN_OPTIONS BUN_INSPECT BUN_INSPECT_PRELOAD BUN_INSTALL',
        );

        // When - it is struck
        const made = struck(runtime);

        // Then - each place begins with NUL, the rest and the runtime handed are as they were
        expect({ refused: made.refused, runtime: text(made.runtime) }).toStrictEqual({
            refused: [],
            runtime:
                'a\0UN_BE_BUNb \0UN_OPTIONS \0UN_OPTIONS \0UN_INSPECT \0UN_INSPECT_PRELOAD BUN_INSTALL',
        });
        expect(text(runtime)).toContain('aBUN_BE_BUNb');
    });

    test('refuses a runtime that names a switch nowhere', () => {
        // Given - a runtime whose Bun reads its debugger's switch under a name the strike does not know
        const made = struck(bytes('BUN_BE_BUN BUN_OPTIONS BUN_DEBUGGER'));

        // Then - the switch not found is named, with where its names are written
        expect(made.refused).toStrictEqual([
            'refused: this Bun names no BUN_INSPECT, so whether it reads that switch under another name is unknown: read the names of the environment its source declares, and write its switches in specs/shipped/__setup__/struck.ts',
        ]);
    });

    test('refuses a program that names a switch, and passes one built from a struck runtime', () => {
        // Given - a program that names a switch, and the same bytes struck
        const program = bytes('BUN_BE_BUN BUN_OPTIONS BUN_INSPECT_NOTIFY');

        // Then - each switch it names is refused, and struck it is passed
        expect(open('engine', program)).toStrictEqual(
            ['BUN_BE_BUN', 'BUN_OPTIONS', 'BUN_INSPECT'].map(
                (name) =>
                    `refused: engine names ${name}, a switch of Bun that runs a file inside the program before its own code: no shipped program is built from a runtime that reads it`,
            ),
        );
        expect(open('engine', struck(program).runtime)).toStrictEqual([]);
    });

    test('the Bun that runs this proof names every switch, and its runtime is written struck', () => {
        // Given - the strike asked for the runtime of the system it runs on
        const copy = join(scratch, 'runtime');

        // When - it runs
        const run = Bun.spawnSync([process.execPath, strike, 'host', copy], { env: {} });

        // Then - it refuses nothing, the strike moves no byte, the copy names no switch, and it runs
        expect({ exitCode: run.exitCode, said: run.stderr.toString() }).toStrictEqual({
            exitCode: 0,
            said: '',
        });
        expect(struck(readFileSync(process.execPath)).runtime).toHaveLength(
            statSync(process.execPath).size,
        );
        expect(open(copy, readFileSync(copy))).toStrictEqual([]);
        expect(Bun.spawnSync([copy, '--version'], { env: {} }).stdout.toString()).toBe(
            `${Bun.version}\n`,
        );
    });

    test('a switch named in the source of a built-in module is renamed, so the module still parses', () => {
        // Given - a runtime whose own JavaScript reads a switch and writes it, beside the name its native code asks for
        const made = struck(
            bytes(
                'BUN_OPTIONS BUN_INSPECT \0BUN_BE_BUN\0 !!env.BUN_BE_BUN,{ ...env, BUN_BE_BUN: "1" }',
            ),
        );

        // Then - the native name holds a NUL, and the source holds a name JavaScript reads
        expect(text(made.runtime)).toBe(
            '\0UN_OPTIONS \0UN_INSPECT \0\0UN_BE_BUN\0 !!env._UN_BE_BUN,{ ...env, _UN_BE_BUN: "1" }',
        );
    });

    test('a program built from the struck runtime of this Bun compiles every built-in it starts processes with', () => {
        // Given - the struck runtime, and a program that forks nothing but holds the module that could
        const copy = join(scratch, 'built-from');
        Bun.spawnSync([process.execPath, strike, 'host', copy], { env: {} });
        const entry = join(scratch, 'entry.ts');
        writeFileSync(
            entry,
            "import { execFileSync, fork } from 'node:child_process';\nconsole.log(typeof fork, execFileSync('/bin/echo', ['ran']).toString().trim());\n",
        );

        // When - the struck runtime builds it ahead, as a shipped program is
        const built = Bun.spawnSync(
            [
                copy,
                'build',
                '--compile',
                '--aot',
                `--compile-executable-path=${copy}`,
                `--outfile=${join(scratch, 'program')}`,
                entry,
            ],
            { cwd: scratch, env: { PATH: '/usr/bin:/bin' } },
        );

        // Then - no built-in is refused by its compiler
        expect({ exitCode: built.exitCode, said: built.stderr.toString() }).toStrictEqual({
            exitCode: 0,
            said: '',
        });
    });

    test('refuses a run given no target', () => {
        // Given - no word at all
        const run = Bun.spawnSync([process.execPath, strike], { env: {} });

        // Then - the strike says what it is given
        expect({ exitCode: run.exitCode, said: run.stderr.toString() }).toStrictEqual({
            exitCode: 1,
            said: 'refused: the strike is given a target of Bun, or `host`, and where to write its runtime\n',
        });
    });
});
