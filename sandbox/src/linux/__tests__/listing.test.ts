import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { currentRun } from '../box.ts';

// value: the harness a written file of tier R declares with, by its whole path, since the file stands in the run.
const harness = join(import.meta.dir, '../../index.ts');

// value: a file of tier R written in the run's image with the body given, then run by bun test as make real runs it.
function ran(name: string, body: string): { code: number; said: string } {
    const folder = join(currentRun(), 'ran', 'probe-listing', name);
    mkdirSync(folder, { recursive: true });
    const file = join(folder, `${name}.real.test.ts`);
    writeFileSync(file, `import { real } from '${harness}';\n${body}\n`);
    const done = Bun.spawnSync([process.execPath, 'test', file], {
        cwd: join(import.meta.dir, '../../../..'),
        timeout: 60_000,
    });
    return { code: done.exitCode, said: done.stderr.toString() };
}

const refusal = 'declares no test in';

// invariant: a file of tier R whose names cannot be listed fails its worker, so make real fails: it never passes
// having run nothing.
describe('listing', () => {
    test('a body that throws after declaring a test fails the file', () => {
        // Given - a body that declares one test, then throws
        const said = ran(
            'throws',
            "real.describe('throws', { on: ['linux'] }, () => {\n    test('one', () => {});\n    throw new Error('the body broke');\n});",
        );

        // Then - the file fails, saying no name was listed
        expect(said.code).not.toBe(0);
        expect(said.said).toContain(refusal);
    });

    test('a body that declares no test fails the file', () => {
        // Given - a body with no test in it
        const said = ran('empty', "real.describe('empty', { on: ['linux'] }, () => {});");

        // Then - the file fails, saying no name was listed
        expect(said.code).not.toBe(0);
        expect(said.said).toContain(refusal);
    });

    test('a describe of tier R inside another describe fails the file', () => {
        // Given - real.describe declared inside a describe of bun test
        const said = ran(
            'nested',
            "describe('outer', () => {\n    real.describe('nested', { on: ['linux'] }, () => {\n        test('one', () => {});\n    });\n});",
        );

        // Then - the file fails, saying no name was listed
        expect(said.code).not.toBe(0);
        expect(said.said).toContain(refusal);
    });

    test('a describe declared on no system fails the file', () => {
        // Given - real.describe declared on an empty list of systems
        const said = ran(
            'nowhere',
            "real.describe('nowhere', { on: [] }, () => {\n    test('one', () => {});\n});",
        );

        // Then - the file fails, saying it is declared on no system
        expect(said.code).not.toBe(0);
        expect(said.said).toContain('refused: nowhere is declared on no system');
    });
});
