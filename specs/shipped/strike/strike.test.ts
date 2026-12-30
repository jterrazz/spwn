import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { asked, asking } from '../__setup__/asked.ts';
import { open, renamed, struck } from '../__setup__/struck.ts';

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
            'aBUN_BE_BUNb BUN_OPTIONS BUN_OPTIONS BUN_INSPECT BUN_INSPECT_PRELOAD BUN_AOT_X BUN_BYTECODE_X BUN_CONFIG_MAX_HTTP_REQUESTS BUN_CONFIG_VERBOSE_FETCH NODE_REDIRECT_WARNINGS BUN_INSTALL',
        );

        // When - it is struck
        const made = renamed(runtime);

        // Then - each place begins with NUL, the rest and the runtime handed are as they were
        expect({ refused: made.refused, runtime: text(made.runtime) }).toStrictEqual({
            refused: [],
            runtime:
                'a\0UN_BE_BUNb \0UN_OPTIONS \0UN_OPTIONS \0UN_INSPECT \0UN_INSPECT_PRELOAD \0UN_AOT_X \0UN_BYTECODE_X \0UN_CONFIG_MAX_HTTP_REQUESTS \0UN_CONFIG_VERBOSE_FETCH \0ODE_REDIRECT_WARNINGS BUN_INSTALL',
        });
        expect(text(runtime)).toContain('aBUN_BE_BUNb');
    });

    test('refuses a runtime that names a switch nowhere', () => {
        // Given - a runtime whose Bun reads its debugger's switch under a name the strike does not know
        const made = renamed(
            bytes(
                'BUN_BE_BUN BUN_AOT_X BUN_BYTECODE_X BUN_OPTIONS BUN_DEBUGGER BUN_CONFIG_MAX_HTTP_REQUESTS BUN_CONFIG_VERBOSE_FETCH NODE_REDIRECT_WARNINGS',
            ),
        );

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
                    `refused: engine names ${name}, a switch of Bun that changes what the program does, writes or says: no shipped program is built from a runtime that reads it`,
            ),
        );
        expect(open('engine', renamed(program).runtime)).toStrictEqual([]);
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
    }, 60_000);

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

    test('a program built from the struck runtime can find fork and run a child', () => {
        // Given - the struck runtime and a program that imports fork and runs the printf listed in reach.txt
        const copy = join(scratch, 'built-from');
        Bun.spawnSync([process.execPath, strike, 'host', copy], { env: {} });
        const entry = join(scratch, 'entry.ts');
        writeFileSync(
            entry,
            "import { execFileSync, fork } from 'node:child_process';\nconsole.log(typeof fork, execFileSync('/usr/bin/printf', ['%s', 'ran']).toString());\n",
        );

        // When - the struck runtime builds it ahead, as a shipped program is
        const program = join(scratch, 'program');
        const options = { cwd: scratch, env: { PATH: '/usr/bin:/bin' } };
        const built = Bun.spawnSync(
            [
                copy,
                'build',
                '--compile',
                '--aot',
                `--compile-executable-path=${copy}`,
                `--outfile=${program}`,
                entry,
            ],
            options,
        );

        // Then - the built-in compiles and the program prints what the child returned
        expect({ exitCode: built.exitCode, said: built.stderr.toString() }).toStrictEqual({
            exitCode: 0,
            said: '',
        });
        const run = Bun.spawnSync([program], options);
        expect({
            exitCode: run.exitCode,
            output: run.stdout.toString(),
            said: run.stderr.toString(),
        }).toStrictEqual({ exitCode: 0, output: 'function ran\n', said: '' });
    }, 60_000);

    // invariant: a runtime is struck only when each place it asks its environment is found, as many times as it was
    // read to be.
    test('refuses a runtime where one of the places it asks its environment is not the one that was read', () => {
        // Given - this Bun, and a copy whose first question of a switch was already answered nothing
        const bun = readFileSync(process.execPath);
        const other = Buffer.from(bun);
        const [first = 0] = asked(other).of.get('BUN_OPTIONS') ?? [];
        other.writeUInt32LE(0xaa_1f_03_e0, first);

        // When - each is struck
        const made = [bun, other].map((runtime) => struck(runtime).refused);

        // Then - this Bun is taken, and the copy refused by its count
        expect(made).toStrictEqual([
            [],
            [
                'refused: this Bun reads BUN_OPTIONS in 2 places and not 3, so the runtime is not the one that was read: read its source again, and write what it asks in specs/shipped/__setup__/asked.ts',
            ],
        ]);
    }, 60_000);

    test('a program whose names alone were struck is refused for what it still takes from its environment', () => {
        // Given - this Bun, its names struck and its questions left
        const named = renamed(readFileSync(process.execPath)).runtime;

        // Then - each question left is refused, the options of its runtime among them
        expect(asking(named)).toStrictEqual([
            'BUN_AOT_',
            'BUN_BE_BUN',
            'BUN_BYTECODE_',
            'BUN_CRASH_REPORT_URL',
            'BUN_DEBUG',
            'BUN_DESTRUCT_VM_ON_EXIT',
            'BUN_FEATURE_FLAG_INTERNAL_FOR_TESTING',
            'BUN_INSPECT',
            ...(process.platform === 'darwin'
                ? ['BUN_INSTRUMENTS', 'BUN_INTERNAL_WEBVIEW_HOST']
                : ['BUN_INTERNAL_NAPI_FORCE_MUSL_CHECK']),
            'BUN_JSC_',
            'BUN_OPTIONS',
            'BUN_RUNTIME_TRANSPILER_CACHE_PATH',
            'BUN_TCC_OPTIONS',
            'BUN_THREADPOOL_STATS',
            ...(process.platform === 'darwin' ? [] : ['BUN_TRACE']),
            'BUN_WATCHER_TRACE',
            'JSC_',
            'NODE_CHANNEL_FD',
            'NODE_COMPILE_CACHE',
            'WTF_numberOfProcessorCores',
            'the options of its runtime',
        ]);
        expect(open('engine', named)).toStrictEqual(
            asking(named).map(
                (name) =>
                    `refused: engine still takes ${name} from its environment: no shipped program is built from a runtime that does`,
            ),
        );
    }, 60_000);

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
