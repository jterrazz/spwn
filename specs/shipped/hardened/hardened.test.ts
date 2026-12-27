import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');

// value: the engine as `make host-engine` builds it for the system it runs on.
const program = join(root, '.artifacts/host/engine');
const worlds: string[] = [];

afterAll(() => {
    for (const world of worlds) {
        rmSync(world, { force: true, recursive: true });
    }
});

interface World {
    readonly folder: string;
    readonly plant: (file: string) => string;
    readonly work: string;
}

interface Driven {
    readonly command?: readonly string[];
    readonly environment?: Readonly<Record<string, string>>;
}

const quiet = 'ignore' as const;

type Way = (world: World, planted: string) => Driven;

// invariant: a program is driven in a world of its own under /tmp: a home it alone may enter, a working folder, and a
// plant, a file that writes the world's mark when anything runs it. The program runs from the working folder with that
// home, a PATH of the system and what the way adds, its input closed, for twenty seconds at most.
function readied(way: Way, by: string) {
    const folder = mkdtempSync('/tmp/hardened-');
    worlds.push(folder);
    const [home = '', work = '', mark = ''] = ['home', 'work', 'ran'].map((name) =>
        join(folder, name),
    );
    mkdirSync(home);
    chmodSync(home, 0o700);
    mkdirSync(work);
    const plant = (file: string): string => {
        mkdirSync(resolve(file, '..'), { recursive: true });
        writeFileSync(file, `require('node:fs').writeFileSync(${JSON.stringify(mark)}, 'ran');\n`);
        return file;
    };
    const { command = [], environment = {} } = way(
        { folder, plant, work },
        plant(join(folder, 'planted.js')),
    );
    return {
        command: [by, ...command],
        mark,
        options: {
            cwd: work,
            env: { HOME: home, PATH: '/usr/bin:/bin', ...environment },
            stderr: quiet,
            stdin: quiet,
            stdout: quiet,
            timeout: 20_000,
        },
    };
}

// value: whether a way ran the plant: the mark is there once the program ended.
function driven(way: Way, by = program): boolean {
    const { command, mark, options } = readied(way, by);
    Bun.spawnSync(command, options);
    return existsSync(mark);
}

type Option = (files: {
    readonly mark: string;
    readonly planted: string;
}) => Readonly<Record<string, string>>;

// value: what the engine answers with an option in its environment: how it ended, what it said, the world's folder
// aside, and whether the mark is there.
function answered(option: Option) {
    const { command, mark, options } = readied(
        (_, planted) => ({ environment: option({ mark: resolve(planted, '../ran'), planted }) }),
        program,
    );
    const run = Bun.spawnSync(command, { ...options, stderr: 'pipe', stdout: 'pipe' });
    return {
        ended: run.exitCode,
        said: `${run.stdout.toString()}${run.stderr.toString()}`.replaceAll(
            resolve(mark, '..'),
            '',
        ),
        wrote: existsSync(mark),
    };
}

const patience = 15_000;

// value: how long a program took, in milliseconds from its start, to dial the debugger it was told to connect to
// (`BUN_INSPECT_CONNECT_TO`), a socket of its world that listens while it runs; none when it never did. The dial itself
// is waited for: it is never only once the program has ended and `within` has passed. A script given stays that long.
async function dialed(by: string, within: number, script = false): Promise<number | undefined> {
    const dial = Promise.withResolvers<undefined>();
    let started = 0;
    let took: number | undefined;
    const listening: { readonly stop: (closeActiveConnections?: boolean) => void }[] = [];
    const { command, options } = readied(({ folder }) => {
        const socket = join(folder, 'debugger.sock');
        const stays = join(folder, 'stays.js');
        writeFileSync(stays, `setTimeout(() => undefined, ${String(within)});\n`);
        listening.push(
            Bun.listen({
                socket: {
                    data: () => undefined,
                    open: () => {
                        took = performance.now() - started;
                        dial.resolve(undefined);
                    },
                },
                unix: socket,
            }),
        );
        return {
            command: script ? [stays] : [],
            environment: { BUN_INSPECT_CONNECT_TO: `unix://${socket}` },
        };
    }, by);
    started = performance.now();
    const child = Bun.spawn(command, options);
    await Promise.race([dial.promise, Promise.all([child.exited, Bun.sleep(within)])]);
    child.kill();
    await child.exited;
    for (const one of listening) {
        one.stop(true);
    }
    return took;
}

// invariant: the engine runs no code but its own. A program running as the user starts the engine with the environment,
// the words and the working folder it chooses, and what the engine then reads of a keychain it reads under the engine's
// signature; so no switch of Bun's runtime, no file of the working folder Bun reads as it starts and no module resolved
// as it runs may run a file inside it. The plant is proved live first: Bun itself, handed it, runs it. The debugger
// runs no file as it starts, so it is held by the socket it is told to dial, which Bun itself dials and the engine does
// not.
describe('hardened', () => {
    test('the plant runs when Bun itself is handed it', () => {
        // Given - the plant handed to the Bun that runs this proof, as its script
        const ran = driven((_, planted) => ({ command: [planted] }), process.execPath);

        // Then - it ran
        expect(ran).toBe(true);
    });

    test('the debugger a program is told to connect to is dialed by Bun itself, and never by the engine', async () => {
        // Given - a debugger listening, named to Bun running a script, then to the engine for no less than that dial took
        const bun = await dialed(process.execPath, patience, true);
        const engine = await dialed(program, Math.max(500, bun ?? 0));

        // Then - Bun dialed it, so the way is live, and the engine did not
        expect({ bun: typeof bun, engine }).toStrictEqual({ bun: 'number', engine: undefined });
    }, 60_000);

    test('no switch of Bun, no file of the working folder and no module beside it runs a planted file inside the engine', () => {
        // Given - the engine built, driven each way a program built by Bun 1.5.0 is
        const ran = {
            beBun: driven((_, planted) => ({
                command: [planted],
                environment: { BUN_BE_BUN: '1' },
            })),
            bunfig: driven(({ work }, planted) => {
                writeFileSync(
                    join(work, 'bunfig.toml'),
                    `preload = [${JSON.stringify(planted)}]\n`,
                );
                return {};
            }),
            moduleOfNodePath: driven(({ folder, plant }) => {
                plant(join(folder, 'modules/cpu-features/index.js'));
                return { environment: { NODE_PATH: join(folder, 'modules') } };
            }),
            moduleOfTheWorkingFolder: driven(({ plant, work }) => {
                plant(join(work, 'node_modules/cpu-features/index.js'));
                return {};
            }),
            optionsPreload: driven((_, planted) => ({
                environment: { BUN_OPTIONS: `--preload=${planted}` },
            })),
            optionsRequire: driven((_, planted) => ({
                environment: { BUN_OPTIONS: `-r ${planted}` },
            })),
        };

        // Then - no way ran the plant
        expect(ran).toStrictEqual({
            beBun: false,
            bunfig: false,
            moduleOfNodePath: false,
            moduleOfTheWorkingFolder: false,
            optionsPreload: false,
            optionsRequire: false,
        });
    }, 200_000);

    test('no option of the runtime changes what the engine says, how it ends or what it writes', () => {
        // Given - the engine, started with nothing, then with each option `closed` proves live in a program over Bun as it ships
        const options: Readonly<Record<string, Option>> = {
            aotOrder: ({ mark }) => ({ BUN_AOT_ORDER_OUT: mark }),
            aotVerbose: () => ({ BUN_AOT_VERBOSE: '1' }),
            bytecodeDigest: ({ mark }) => ({ BUN_BYTECODE_DIGEST_OUT: mark }),
            bytecodeOrder: ({ mark }) => ({ BUN_BYTECODE_ORDER_OUT: mark }),
            functionOverrides: ({ planted }) => ({ BUN_JSC_functionOverrides: planted }),
            heapTooSmall: () => ({ BUN_JSC_structureHeapSizeInKB: '1' }),
            inspectPreload: ({ planted }) => ({ BUN_INSPECT_PRELOAD: planted }),
            ipc: () => ({ NODE_CHANNEL_FD: 'x' }),
            options: ({ planted }) => ({ BUN_OPTIONS: `--preload=${planted}` }),
            processors: () => ({ WTF_numberOfProcessorCores: 'x' }),
            signalOfTheCollector: () => ({ JSC_SIGNAL_FOR_GC: '0' }),
            unknown: () => ({ BUN_JSC_none: '1' }),
        };

        // When - each is started
        const plain = answered(() => ({}));
        const said = Object.entries(options).map(
            ([name, option]) => [name, answered(option)] as const,
        );

        // Then - each answers as the one started with nothing, and none wrote a file
        expect(plain.wrote).toBe(false);
        expect(Object.fromEntries(said)).toStrictEqual(
            Object.fromEntries(said.map(([name]) => [name, plain])),
        );
    }, 200_000);
});
