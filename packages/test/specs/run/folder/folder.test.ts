import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { heldFolder, lastingFolder, rootOf, sweep } from '../../../run/folder.ts';

const preload = join(import.meta.dir, '../../__setup__/preload.ts');
const source = join(import.meta.dir, '../../../run/folder.ts');
const made: string[] = [];

function root(): string {
    const folder = heldFolder('r');
    made.push(folder);
    return folder;
}

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: how a run of one test file ends, what it leaves under its root and what it says, its temporary folder the
// one of the proof.
function ran(body: string): {
    readonly code: null | number;
    readonly left: readonly string[];
    readonly said: string;
} {
    const cwd = root();
    writeFileSync(
        join(cwd, 'one.test.ts'),
        `import { heldFolder, lastingFolder } from ${JSON.stringify(source)};\ntest('one', () => {\n    ${body}\n});\n`,
    );
    const run = spawnSync(process.execPath, ['test', '--preload', preload, './one.test.ts'], {
        cwd,
        encoding: 'utf8',
        env: { ...process.env, TMPDIR: cwd },
    });
    const own = `t${String(run.pid)}.`;
    return {
        code: run.status,
        left: readdirSync(rootOf(cwd)).filter((name) => name.startsWith(own)),
        said: run.stderr,
    };
}

describe('folder', () => {
    test('fails a run whose test leaves a folder, and names the folder', () => {
        // Given - a test that makes a folder and removes nothing
        const { code, left, said } = ran("heldFolder('forgotten-');");

        // Then - the run fails, says what was left and still removes it
        expect(code).toBe(1);
        expect(said).toContain('the tests left 1 in the temporary folder: forgotten-');
        expect(left).toStrictEqual([]);
    });

    test('passes a run whose folder was made to last as long as it', () => {
        // Given - a test that makes a lasting folder
        const { code, left } = ran("lastingFolder('door');");

        // Then - the run passes, and nothing of it is left
        expect(code).toBe(0);
        expect(left).toStrictEqual([]);
    });

    test('fails a run whose test leaves a folder named as a lasting one is', () => {
        // Given - a test that makes a folder of that name by hand
        const { code, said } = ran("lastingFolder('door'); heldFolder('door-');");

        // Then - only the one made to last is passed over
        expect(code).toBe(1);
        expect(said).toContain('the tests left 1 in the temporary folder: door-');
    });

    test('sweeps the folder of a run that is gone, and no other', () => {
        // Given - the folder of a run that ended, one of a living run, and one that bears such a name and no mark
        const at = root();
        const { pid } = spawnSync('/bin/sh', ['-c', 'exit 0']);
        const gone = `t${String(pid)}.abcdef`;
        const living = `t${String(process.pid)}.abcdef`;
        const backup = `t${String(pid)}.backup`;
        for (const name of [gone, living, backup]) {
            mkdirSync(join(at, name));
        }
        writeFileSync(join(at, gone, '.run'), `${String(pid)}\n`);
        writeFileSync(join(at, living, '.run'), `${String(process.pid)}\n`);

        // Then - only the first is swept
        expect(sweep(at)).toStrictEqual([gone]);
        expect(readdirSync(at).toSorted()).toStrictEqual([backup, living].toSorted());
    });

    test('makes a lasting folder inside the temporary folder of the run', () => {
        // Given - a folder asked to last
        const folder = lastingFolder('proof');

        // Then - it stands in the folder of the run, under its own name
        expect(existsSync(folder)).toBe(true);
        expect(dirname(folder)).toBe(realpathSync(tmpdir()));
        expect(basename(folder)).toStartWith('proof-');
    });
});
