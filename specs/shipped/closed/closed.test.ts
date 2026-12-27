import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const strike = join(tree, 'specs/shipped/__setup__/strike.ts');
const scratch = mkdtempSync(join(tmpdir(), 'closed-'));
const toy = join(scratch, 'toy.ts');
const host = `bun-${process.platform}-${process.arch}`;
const makefile = readFileSync(join(tree, 'Makefile'), 'utf8');
const flagsOf = (found: null | RegExpExecArray): readonly string[] =>
    found?.groups?.flags?.split(' ') ?? [];
const sealed = flagsOf(/^SEALED = (?<flags>.+)$/mu.exec(makefile));
// value: the flags of a program compiled ahead; one built for another system than its build's keeps its source.
const ahead = flagsOf(/^AHEAD := (?<flags>.+)$/mu.exec(makefile));
// value: what the Makefile writes in a program it builds, which none started here reads.
const fixed = ['SPWN_DOOR', 'SPWN_GUARD'].flatMap((name) => ['--define', `${name}="none"`]);

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

// value: this Bun, struck as the Makefile strikes the one its programs are built over.
function struck(): string {
    const runtime = join(scratch, 'runtime');
    const run = Bun.spawnSync([process.execPath, strike, 'host', runtime]);
    if (run.exitCode !== 0) {
        throw new Error(run.stderr.toString());
    }
    return runtime;
}

// value: a program built for this system as the Makefile builds one to ship: over a runtime, which compiles it itself
// when it is compiled ahead.
function built(entry: string, flags: readonly string[], runtime: string, name: string): string {
    const program = join(scratch, name);
    const run = Bun.spawnSync(
        [
            flags.includes('--aot') ? runtime : process.execPath,
            'build',
            '--compile',
            ...flags,
            ...sealed,
            ...fixed,
            `--compile-executable-path=${runtime}`,
            `--target=${host}`,
            `--outfile=${program}`,
            entry,
        ],
        { cwd: tree },
    );
    if (run.exitCode !== 0) {
        throw new Error(run.stderr.toString());
    }
    return program;
}

type World = { readonly mark: string; readonly override: string; readonly planted: string };

const override = `override %%%{
  return "own";
}%%%
with %%%{
  return "another";
}%%%
`;

// value: one variable each, and what it is given: a file that marks once it is run, one to be written, or a number.
type Way = readonly [name: string, value: (world: World) => string];
const ways: readonly Way[] = [
    ['BUN_AOT_VERBOSE', () => '1'],
    ['BUN_BE_BUN', () => '1'],
    ['BUN_BYTECODE_DIGEST_OUT', ({ mark }) => mark],
    ['BUN_BYTECODE_ORDER_OUT', ({ mark }) => mark],
    ['BUN_CONFIG_MAX_HTTP_REQUESTS', () => 'x'],
    ['BUN_CONFIG_VERBOSE_FETCH', () => '1'],
    ['BUN_INSPECT_PRELOAD', ({ planted }) => planted],
    ['BUN_JSC_functionOverrides', (world) => world.override],
    ['BUN_JSC_none', () => '1'],
    ['BUN_JSC_structureHeapSizeInKB', () => '1'],
    ['BUN_OPTIONS', ({ planted }) => `--preload=${planted}`],
    ['NODE_CHANNEL_FD', () => 'x'],
    ['NODE_REDIRECT_WARNINGS', ({ mark }) => mark],
    ['WTF_numberOfProcessorCores', () => 'x'],
];
// value: the same for Linux alone, whose collector asks a thread to wait by a signal.
const ofLinux: readonly Way[] = [['JSC_SIGNAL_FOR_GC', () => '0']];
const every = process.platform === 'linux' ? [...ways, ...ofLinux] : ways;

// value: a program that starts another by the system's own call, given the call's number, what its environment holds
// under an empty name, and its words: neither Bun nor a shell writes that name. A name struck is empty to the system it is
// asked of: macOS answers what is there, Linux nothing.
const nameless = `my ($number, $value, @words) = @ARGV;
my @environment = ((map { "$_=$ENV{$_}" } 'HOME', 'PATH'), "=$value");
my $given = pack('p' x @words . 'J', @words, 0);
my $around = pack('p' x @environment . 'J', @environment, 0);
syscall($number + 0, $words[0], $given, $around);
die "not started: $!";`;
const starting = process.platform === 'linux' && process.arch === 'arm64' ? '221' : '59';
const unnamed = (value: string, ...words: readonly string[]): readonly string[] => [
    '/usr/bin/perl',
    '-e',
    nameless,
    starting,
    value,
    ...words,
];

// value: what a program given a plant as its word answers in a world of its own, with one variable or none, given under
// its own name or an empty one: how it ended, what it said without the number of its process, and whether the mark is
// there.
function answered(program: string, way?: Way, named = true): object {
    const folder = mkdtempSync(join(scratch, 'world-'));
    const world = {
        mark: join(folder, 'mark'),
        override: join(folder, 'override'),
        planted: join(folder, 'planted.js'),
    };
    mkdirSync(join(folder, 'home'), { mode: 0o700 });
    writeFileSync(world.override, override);
    writeFileSync(
        world.planted,
        `require('node:fs').writeFileSync(${JSON.stringify(world.mark)}, 'ran');\n`,
    );
    const words = [program, world.planted];
    const value = way?.[1](world) ?? '';
    const run = Bun.spawnSync(named ? words : [...unnamed(value, ...words)], {
        cwd: folder,
        env: {
            HOME: join(folder, 'home'),
            PATH: '/usr/bin:/bin',
            ...(way === undefined || !named ? {} : { [way[0]]: value }),
        },
        stdin: 'ignore',
        timeout: 20_000,
    });
    return {
        ended: run.exitCode,
        marked: existsSync(world.mark),
        said: `${run.stdout.toString()}${run.stderr.toString()}`
            .replaceAll(folder, '')
            .replaceAll(/\(\w+:\d+\)/gu, ''),
    };
}

// value: the variables a program took: those with which it does not answer as it does with none.
function taken(program: string, named = true): readonly string[] {
    const plain = answered(program);
    return every
        .filter((way) => !Bun.deepEquals(answered(program, way, named), plain))
        .map(([name]) => name);
}

// value: a program that says what its runtime is, warns, and asks a page of itself.
const small = `function own() {
  return "own";
}
console.log(own());
process.emitWarning("warned");
const near = Bun.serve({ fetch: () => new Response(""), port: 0 });
await fetch(near.url);
await near.stop(true);
`;

// invariant: options of the runtime are not taken from the environment of a shipped program, whoever starts it: the
// same ways, tried on the same program over the runtime as Bun ships it, are taken, so the proof sees one. A program
// that keeps its source takes more, a function of its own replaced by a file among them.
describe('closed', () => {
    const compiled: readonly string[] = [
        'BUN_AOT_VERBOSE',
        'BUN_BE_BUN',
        'BUN_INSPECT_PRELOAD',
        'BUN_JSC_none',
        'BUN_JSC_structureHeapSizeInKB',
        'BUN_OPTIONS',
        'NODE_CHANNEL_FD',
        'WTF_numberOfProcessorCores',
        'JSC_SIGNAL_FOR_GC',
    ];
    const requests = 'BUN_CONFIG_MAX_HTTP_REQUESTS';
    const kept = every.map(([name]) => name).filter((name) => name !== 'BUN_AOT_VERBOSE');
    const named = (live: readonly string[]): readonly string[] =>
        every.map(([name]) => name).filter((name) => live.includes(name));

    test.each([
        ['the command line', join(tree, 'apps/cli/spwn.bin.ts'), ahead, [...compiled, requests]],
        ['the engine', join(tree, 'apps/engine/engine.bin.ts'), ahead, compiled],
        ['a program that keeps its source', toy, [], kept],
    ])(
        'options of the runtime are not taken from the environment of %s',
        (_what, entry, flags, live) => {
            // Given - the program over the runtime that ships, and over the one Bun ships
            writeFileSync(toy, small);
            const shipped = built(entry, flags, struck(), 'shipped');
            const open = built(entry, flags, process.execPath, 'open');

            // When - each is started with each option in its environment
            const told = [shipped, open].map((program) => taken(program));

            // Then - the shipped one takes none, under its name or an empty one, and the other each that lives in it
            expect([...told, taken(shipped, false)]).toStrictEqual([[], named(live), []]);
        },
        180_000,
    );

    test('a value under an empty name reaches a program started so', () => {
        // Given - a program of the system that prints its environment, started with one
        const run = Bun.spawnSync([...unnamed('a value', '/usr/bin/env')], {
            env: { HOME: scratch, PATH: '/usr/bin:/bin' },
        });

        // Then - it is there, so the proof above gives one
        expect(run.stdout.toString().split('\n')).toContain('=a value');
    });

    // invariant: no file of the folder a program is started in is read before its first line, and no text is made code:
    // Bun takes each from a flag of the build, so every build of the Makefile carries them all.
    test.each(['darwin', 'guest-programs', 'host-engine'])(
        'every program `make %s` builds carries each flag that keeps it from a folder and from text',
        (target) => {
            // Given - the recipe of the target, printed and not run
            const flags = [
                '--no-compile-autoload-bunfig',
                '--no-compile-autoload-dotenv',
                '--no-compile-autoload-tsconfig',
                '--no-compile-autoload-package-json',
                '--disallow-code-generation-from-strings',
            ];
            const run = Bun.spawnSync(['make', '--no-print-directory', '-n', target], {
                cwd: tree,
            });
            const builds = run.stdout
                .toString()
                .split('\n')
                .filter((line) => line.includes(' build --compile '))
                .map((line) => line.split(' '));

            // Then - it builds a program, and none lacks a flag
            expect(builds.length).toBeGreaterThan(0);
            expect(
                builds.map((words) => flags.filter((flag) => !words.includes(flag))),
            ).toStrictEqual(builds.map(() => []));
        },
    );
});
