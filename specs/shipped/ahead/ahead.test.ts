import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const host = `bun-${process.platform}-${process.arch}`;
const scratch = mkdtempSync(join(tmpdir(), 'ahead-'));
const source = join(scratch, 'said.ts');

// value: the flags the Makefile gives a program that starts from bytecode.
const ahead = (
    /^AHEAD := (?<flags>.+)$/mu.exec(readFileSync(join(tree, 'Makefile'), 'utf8'))?.groups?.flags ??
    ''
).split(' ');

function ran(command: readonly string[]) {
    const run = Bun.spawnSync([...command], {
        cwd: tree,
        env: { HOME: scratch, PATH: '/usr/bin:/bin' },
        timeout: 60_000,
    });
    return { exit: run.exitCode ?? -1, said: run.stdout.toString(), wrong: run.stderr.toString() };
}

// value: the runtime a shipped program is built over, made as the build makes it.
function runtimeOf(name: string): string {
    const runtime = join(scratch, `${name}-runtime`);
    const { exit, wrong } = ran([
        process.execPath,
        'specs/shipped/__setup__/strike.ts',
        'host',
        runtime,
    ]);
    if (exit !== 0) {
        throw new Error(wrong);
    }
    return runtime;
}

// value: a program of one line built over a runtime with the flags given, its metafile beside it.
function built(name: string, flags: readonly string[], runtime: string): string {
    const program = join(scratch, name);
    writeFileSync(
        source,
        'function said(): string {\n    return "said";\n}\nconsole.log(said());\n',
    );
    const { exit, wrong } = ran([
        process.execPath,
        'build',
        '--compile',
        ...flags,
        `--compile-executable-path=${runtime}`,
        `--target=${host}`,
        `--metafile=${program}.json`,
        `--outfile=${program}`,
        source,
    ]);
    if (exit !== 0) {
        throw new Error(wrong);
    }
    return program;
}

function checked(program: string, runtime: string): readonly [number, string, string] {
    const check = ['specs/shipped/__setup__/check.ts', program, `${program}.json`, runtime];
    const { exit, said, wrong } = ran([process.execPath, ...check]);
    return [exit, said, wrong];
}

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

// invariant: Bun starts a program from its source in silence when it has no bytecode it takes, so the check of a build
// reads each program for its bytecode.
describe('ahead', () => {
    test('a program built with the flags of the Makefile holds bytecode, and the check says what it did not see', () => {
        // Given - a program built with those flags
        const runtime = runtimeOf('with');
        const program = built('with', ahead, runtime);

        // Then - it is passed, and still does what it says
        expect(checked(program, runtime)).toStrictEqual([
            0,
            `${program} holds bytecode; that its runtime takes it is not checked here\n`,
            '',
        ]);
        expect(ran([program])).toStrictEqual({ exit: 0, said: 'said\n', wrong: '' });
    });

    test('a program with no bytecode is refused', () => {
        // Given - the same program built without the flags
        const runtime = runtimeOf('without');
        const program = built('without', [], runtime);

        // Then - it is refused
        expect(checked(program, runtime)).toStrictEqual([
            1,
            '',
            `refused: ${program} holds no bytecode, so it would start from its source, slower\n`,
        ]);
    });
});
