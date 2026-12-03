import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');

// value: the port's engine as `make port-differential` builds it for the system it runs on.
const program = join(root, '.artifacts/port/engine');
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

// invariant: a program is driven in a world of its own under /tmp: a home it alone may enter, a working folder, and a
// plant, a file that writes the world's mark when anything runs it. The program runs from the working folder with that
// home, a PATH of the system and what the way adds, its input closed, for twenty seconds at most; it was driven when
// the mark is there.
function driven(way: (world: World, planted: string) => Driven, by = program): boolean {
    const folder = mkdtempSync('/tmp/port-hardened-');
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
    Bun.spawnSync([by, ...command], {
        cwd: work,
        env: { HOME: home, PATH: '/usr/bin:/bin', ...environment },
        stderr: 'ignore',
        stdin: 'ignore',
        stdout: 'ignore',
        timeout: 20_000,
    });
    return existsSync(mark);
}

// invariant: the engine runs no code but its own (PLAN-TS amendment 94). A program running as the user starts the
// engine with the environment, the words and the working folder it chooses, and what the engine then reads of a
// keychain it reads under the engine's signature; so no switch of Bun's runtime, no file of the working folder Bun
// reads as it starts and no module resolved as it runs may run a file inside it. The plant is proved live first: Bun
// itself, handed it, runs it.
describe('hardened', () => {
    test('the plant runs when Bun itself is handed it', () => {
        // Given - the plant handed to the Bun that runs this proof, as its script
        const ran = driven((_, planted) => ({ command: [planted] }), process.execPath);

        // Then - it ran
        expect(ran).toBe(true);
    });

    test('no switch of Bun, no file of the working folder and no module beside it runs a planted file inside the engine', () => {
        // Given - the engine built, driven each way a program built by Bun 1.4.5 is
        const ran = {
            beBun: driven((_, planted) => ({
                command: [planted],
                environment: { BUN_BE_BUN: '1' },
            })),
            bunfig: driven(({ work }, planted) => {
                writeFileSync(join(work, 'bunfig.toml'), `preload = [${JSON.stringify(planted)}]\n`);
                return {};
            }),
            inspectPreload: driven((_, planted) => ({
                environment: {
                    BUN_INSPECT: 'ws://127.0.0.1:0/hardened',
                    BUN_INSPECT_PRELOAD: planted,
                },
            })),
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
            inspectPreload: false,
            moduleOfNodePath: false,
            moduleOfTheWorkingFolder: false,
            optionsPreload: false,
            optionsRequire: false,
        });
    }, 200_000);
});
