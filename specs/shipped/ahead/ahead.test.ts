import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { removed, unlisted, whole } from '../__setup__/removed.ts';
import { open } from '../__setup__/struck.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'ahead-'));
const runtime = join(scratch, 'runtime');
const list = readFileSync(join(tree, 'specs/shipped/ahead/removed.txt'), 'utf8');

// value: the flags the Makefile gives a program compiled ahead.
const ahead = (
    /^AHEAD := (?<flags>.+)$/mu.exec(readFileSync(join(tree, 'Makefile'), 'utf8'))?.groups?.flags ??
    ''
).split(' ');

function ran(command: readonly string[], ...args: readonly string[]) {
    const run = Bun.spawnSync([...command, ...args], {
        cwd: tree,
        env: { HOME: scratch, PATH: '/usr/bin:/bin' },
        timeout: 60_000,
    });
    return { exit: run.exitCode ?? -1, said: run.stdout.toString(), wrong: run.stderr.toString() };
}

// value: a program of the source given, built as a shipped one is by the struck runtime, with what its build said.
function built(name: string, source: string): { program: string; exit: number; report: string } {
    const strike = ran([process.execPath, 'specs/shipped/__setup__/strike.ts', 'host', runtime]);
    if (strike.exit !== 0) {
        throw new Error(strike.wrong);
    }
    const program = join(scratch, name);
    writeFileSync(`${program}.ts`, source);
    const run = ran([
        runtime,
        'build',
        '--compile',
        ...ahead,
        '--explain=trim',
        '--disallow-code-generation-from-strings',
        `--compile-executable-path=${runtime}`,
        `--metafile=${program}.json`,
        `--outfile=${program}`,
        `${program}.ts`,
    ]);
    return { exit: run.exit, program, report: `${run.said}\n${run.wrong}` };
}

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

// invariant: a program for the system it is built on is compiled ahead, with the parts of Bun it never uses taken out,
// and the build itself refuses what would only fail once the program runs.
describe('ahead', () => {
    test('a program compiled by the struck runtime runs, names no switch, and makes no code of text', () => {
        // Given - a program that starts itself again, whose built-in module writes a switch, and that asks for code of text
        const { exit, program } = built(
            'said',
            "import { spawnSync } from 'node:child_process';\nif (process.argv.includes('told')) {\n    console.log('ran');\n} else {\n    let made = 'made';\n    try {\n        new Function('return 1')();\n    } catch (error) {\n        made = error instanceof EvalError ? 'refused' : 'other';\n    }\n    const again = spawnSync(process.execPath, ['told']);\n    console.log(String(again.error ?? again.stdout).trim(), made);\n}\n",
        );

        // Then - it is built, no switch is in its bytes, and it does what it says
        expect(exit).toBe(0);
        expect(open(program, readFileSync(program))).toStrictEqual([]);
        expect(ran([program])).toStrictEqual({ exit: 0, said: 'ran refused\n', wrong: '' });
    });

    test('a module that cannot be compiled ahead fails the build', () => {
        // Given - a program that asks for a macro, which the compiler does not run
        writeFileSync(join(scratch, 'told.ts'), "export const told = () => 'told';\n");
        const { exit } = built(
            'macro',
            "import { told } from './told.ts' with { type: 'macro' };\nconsole.log(told());\n",
        );

        // Then - no program is left to start from its source in silence
        expect(exit).toBe(1);
    });

    test('a part of Bun taken out though the program asks for it as it runs fails the check of its build', () => {
        // Given - a program that asks for a part by a name only its run gives, and the list of what may be taken out
        const { program, report } = built(
            'asking',
            "function part(from: any, name: string): any {\n    return from[name];\n}\nconst [home = '', name = ''] = process.argv.slice(2);\ntry {\n    part(part(globalThis, home), name)('asked');\n    console.log('kept');\n} catch (error) {\n    console.log(Reflect.get(Object(error), 'code'));\n}\n",
        );

        // Then - the run fails for want of the part, and the check of the build had refused the program for it
        expect(ran([program], 'Bun', 'hash').said).toBe('ERR_FEATURE_REMOVED\n');
        expect(unlisted(program, report, list)).toContain(
            `refused: ${program} was built without Bun.hash, which specs/shipped/ahead/removed.txt does not list`,
        );
    });

    test('a program built with parts taken out is told from one that holds the whole of Bun, with or without a report', () => {
        // Given - the runtime a program is built from, and one built with parts out by the flag alone, which reports nothing
        const { program } = built('cut', "console.log('cut');\n");
        const plain = `${program}-plain`;
        const flags = ['build', '--compile', '--trim', `--compile-executable-path=${runtime}`];
        const run = ran([runtime, ...flags, `--outfile=${plain}`, `${program}.ts`]);

        // Then - the runtime alone is whole, so the check asks each of the two others for its report
        expect(run.exit).toBe(0);
        expect([runtime, program, plain].map((one) => whole(readFileSync(one)))).toStrictEqual([
            true,
            false,
            false,
        ]);
    });

    test('a part one program alone may lack is refused to another, and a report that names none passes nothing', () => {
        // Given - the line of a report, and a list that gives that part to the command line alone
        const report = 'aot: trim: removed Bun.zstdDecompressSync (zstd): unused\n';
        const only = '# a comment\nspwn: Bun.zstdDecompressSync\n';

        // Then - the command line is passed, the engine refused, and a report of nothing refused too
        expect(removed(report)).toStrictEqual(['Bun.zstdDecompressSync']);
        expect(unlisted('a/spwn', report, only)).toStrictEqual([]);
        expect(unlisted('a/engine', report, only)).toStrictEqual([
            'refused: a/engine was built without Bun.zstdDecompressSync, which specs/shipped/ahead/removed.txt does not list',
        ]);
        expect(unlisted('a/spwn', '', only)).toStrictEqual([
            'refused: the report of a/spwn names no part taken out, so what it lacks is unknown',
        ]);
    });
});
