import { settled } from '@spwn/specs/systems';
import { mkdtempSync, rmSync } from 'node:fs';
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

// invariant: the engine ships as a program built by `bun build --compile`, so the transport is proved there too: ssh2's
// optional native addon `cpu-features` cannot be bundled and the build fails on it unless it is marked external, which
// is a finding the Makefile's build bodies carry; marked, the program builds and tells the same capabilities, the same
// story against the real sshd, and the same link with the Go oracle as the harness does.
describe('compiled.guest', () => {
    afterEach(settled);

    test('a build that does not mark cpu-features external fails on its native require', async () => {
        // Given - the harness built as the engine is, with no flag

        const made = await built('unflagged', []);

        // Then - the build fails on the addon's file
        expect(made.exit).not.toBe(0);
        expect(made.said).toContain('cpufeatures.node');
    });

    test('a build that marks cpu-features external builds', async () => {
        // Given - the same build with the flag the Makefile's build bodies carry
        const made = await built('settle', ['--external', 'cpu-features']);

        // Then - it builds
        expect(made.exit).toBe(0);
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

    test('the built program meets the Go oracle, and none fails', async () => {
        // Given - the built program run against the Go oracle's door, dial and agent client
        const told = await spawned([join(folder, 'settle'), 'link', '--world', worldFile]);

        // Then - every check holds
        expect(failing(told.said)).toStrictEqual([]);
        expect(told.exit).toBe(0);
    }, 240_000);
});
