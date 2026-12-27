import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const check = fileURLToPath(new URL('../__setup__/check.ts', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'check-'));

// value: the words of Bun's command line that say a program lacks no part of it.
const whole = 'Usage: bun upgrade [flags]';

// value: what the check answers of a program whose report says nothing.
function unreported(program = '') {
    return {
        exitCode: 1,
        said: `refused: the report of ${program} names no part taken out, so what it lacks is unknown\n`,
    };
}

// value: a program of the bytes given with a metafile that reads, and the report of its build, if any.
function laid(name: string, bytes: string, report?: string): readonly string[] {
    const program = join(scratch, name);
    writeFileSync(program, bytes);
    writeFileSync(
        `${program}.json`,
        `{"inputs":{"apps/cli/spwn.bin.ts":{}},"outputs":{"./${name}":{}}}`,
    );
    if (report === undefined) {
        return [program, `${program}.json`];
    }
    writeFileSync(`${program}.trim`, report);
    return [program, `${program}.json`, `${program}.trim`];
}

afterAll(() => {
    rmSync(scratch, { force: true, recursive: true });
});

function checked(...words: readonly string[]): {
    readonly exitCode: number;
    readonly said: string;
} {
    const run = Bun.spawnSync([process.execPath, check, ...words], { env: {} });
    return { exitCode: run.exitCode ?? -1, said: run.stderr.toString() };
}

describe('check', () => {
    test('refuses a program that is not there', () => {
        // Given - a program path with nothing at it, and a metafile that reads
        const program = join(scratch, 'gone');
        const meta = join(scratch, 'gone.json');
        writeFileSync(meta, '{"inputs":{"apps/engine/engine.bin.ts":{}},"outputs":{"./gone":{}}}');

        // Then - it is refused before its metafile is read
        expect(checked(program, meta)).toStrictEqual({
            exitCode: 1,
            said: `refused: ${program} is not there, so it cannot be checked\n`,
        });
    });

    test('refuses a program whose metafile is not there', () => {
        // Given - a program, and no metafile beside it
        const program = join(scratch, 'engine');
        writeFileSync(program, '');

        // Then - what its build took is unknown, so it is refused
        expect(checked(program, join(scratch, 'engine.json'))).toStrictEqual({
            exitCode: 1,
            said: `refused: the metafile of ${program} cannot be read, so whether a seam of a proof reached its build is unknown\n`,
        });
    });

    test('refuses a program that names a switch of Bun', () => {
        // Given - a program built from product code alone, by a runtime that still reads a switch
        const program = join(scratch, 'open');
        const meta = join(scratch, 'open.json');
        writeFileSync(program, 'a runtime that reads BUN_BE_BUN');
        writeFileSync(meta, '{"inputs":{"apps/engine/engine.bin.ts":{}},"outputs":{"./open":{}}}');

        // Then - the switch is named, and the program is not passed
        expect(checked(program, meta)).toStrictEqual({
            exitCode: 1,
            said: `refused: ${program} names BUN_BE_BUN, a switch of Bun that runs a file inside the program before its own code: no shipped program is built from a runtime that reads it\n`,
        });
    });

    test('refuses a program built without a part no list holds, and passes one built without a listed part', () => {
        // Given - two programs, and the report of each: Bun.hash is on no list, and bun lint is
        const asked = laid(
            'asked',
            'compiled ahead',
            'aot: trim: removed Bun.hash (hash): unused\n',
        );
        const unused = laid('unused', 'compiled ahead', 'aot: trim: removed bun lint: unused\n');

        // Then - the part is named and the program refused, and the other passes in silence
        expect([checked(...asked), checked(...unused)]).toStrictEqual([
            {
                exitCode: 1,
                said: `refused: ${asked[0]} was built without Bun.hash, which specs/shipped/ahead/removed.txt does not list\n`,
            },
            { exitCode: 0, said: '' },
        ]);
    });

    test('refuses a program that lacks parts of Bun with no report of them, an empty one or one not there, and passes a whole one', () => {
        // Given - a program that lacks parts, its check handed no report, an empty one and one not there
        const alone = laid('alone', 'parts taken out');
        const empty = laid('empty', 'parts taken out', '');
        const gone = [...alone, join(scratch, 'gone.trim')];

        // Then - each is refused, and a program that holds the whole of Bun needs no report
        expect([checked(...alone), checked(...empty), checked(...gone)]).toStrictEqual([
            unreported(alone[0]),
            unreported(empty[0]),
            unreported(alone[0]),
        ]);
        expect(checked(...laid('whole', whole))).toStrictEqual({ exitCode: 0, said: '' });
    });

    test('refuses a run given no program', () => {
        // Given - no word at all

        // Then - the check says what it is given
        expect(checked()).toStrictEqual({
            exitCode: 1,
            said: 'refused: the check is given a program and the metafile of its build\n',
        });
    });
});
