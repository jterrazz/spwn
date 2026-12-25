import { settled } from '@spwn/test/double';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { arranged, worldFile } from './__setup__/arranged.ts';

arranged();

const folder = mkdtempSync(join(tmpdir(), 't0-ssh-compiled-'));
const program = resolve(import.meta.dir, '__setup__/settle.ts');

afterAll(() => {
    rmSync(folder, { force: true, recursive: true });
});

const spawned = async (words: string[]): Promise<{ exit: number; said: string }> => {
    const run = Bun.spawn(words, { stderr: 'pipe', stdout: 'pipe' });
    const exit = await run.exited;
    const out = await new Response(run.stdout).text();
    const err = await new Response(run.stderr).text();
    return { exit, said: `${out}${err}` };
};

const failing = (said: string): string[] =>
    said
        .split('\n')
        .filter((line) => line.startsWith('FAIL'))
        .map((line) => line.slice(0, 200));

const built = async (name: string, flags: string[]): Promise<{ exit: number; said: string }> =>
    await spawned([
        process.execPath,
        'build',
        '--compile',
        ...flags,
        program,
        '--outfile',
        join(folder, name),
    ]);

// invariant: the engine ships as a program built by `bun build --compile --aot`, so the transport is proved there too: ssh2's
// optional native addon `cpu-features` cannot be bundled, and a module left out of the bundle is one the program asks
// its working folder for as it runs, so the patch takes ssh2's `require` of it away. The program builds with no module
// left out, names that module nowhere, and tells the same capabilities, the same story against the real sshd, and the
// same door, dial and limits as the harness does.
describe('compiled.guest', () => {
    afterEach(settled);

    test('the harness builds with no module left out, and the program asks for no cpu-features', async () => {
        // Given - the harness built ahead as the engine is, with no compiler left in it and no code made of text
        const made = await built('settle', [
            '--aot',
            '--trim',
            '--disallow-code-generation-from-strings',
        ]);

        // Then - it builds, and the program holds no require of the addon
        expect(made.exit).toBe(0);
        expect(readFileSync(join(folder, 'settle')).indexOf('require("cpu-features")')).toBe(-1);
    });

    test('the built program tells the capabilities, and none fails', async () => {
        // Given - the built program asked what ssh2 offers
        const told = await spawned([join(folder, 'settle'), 'capabilities']);

        // Then - every check holds
        expect(failing(told.said)).toStrictEqual([]);
        expect(told.exit).toBe(0);
    });

    test('the built program tells the story against the real sshd, and none fails', async () => {
        // Given - the built program told the guest story against the guest's sshd
        const told = await spawned([join(folder, 'settle'), 'story', '--world', worldFile]);

        // Then - every check holds
        expect(failing(told.said)).toStrictEqual([]);
        expect(told.exit).toBe(0);
    }, 120_000);

    test('the built program meets its peers at the door and the dial, and none fails', async () => {
        // Given - the built program's door and dial met by ssh2's peers, and the handshake's limits
        const told = await spawned([join(folder, 'settle'), 'link', '--world', worldFile]);

        // Then - every check holds
        expect(failing(told.said)).toStrictEqual([]);
        expect(told.exit).toBe(0);
    }, 240_000);
});
