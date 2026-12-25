import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const check = fileURLToPath(new URL('../__setup__/check.ts', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'check-'));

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
        writeFileSync(meta, '{"inputs":{"app/engine/engine.bin.ts":{}},"outputs":{"./gone":{}}}');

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
        writeFileSync(meta, '{"inputs":{"app/engine/engine.bin.ts":{}},"outputs":{"./open":{}}}');

        // Then - the switch is named, and the program is not passed
        expect(checked(program, meta)).toStrictEqual({
            exitCode: 1,
            said: `refused: ${program} names BUN_BE_BUN, a switch of Bun that runs a file inside the program before its own code: no shipped program is built from a runtime that reads it\n`,
        });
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
