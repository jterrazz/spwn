import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const pinned = readFileSync(join(tree, '.bun-version'), 'utf8').trim();
const make = Bun.which('make') ?? 'make';
const stubs = mkdtempSync(join(tmpdir(), 'pinned-'));

afterAll(() => {
    rmSync(stubs, { force: true, recursive: true });
});

function madeWith(version: string): { readonly exitCode: number; readonly said: string } {
    const folder = mkdtempSync(join(stubs, 'bun-'));
    writeFileSync(join(folder, 'bun'), `#!/bin/sh\necho ${version}\n`);
    chmodSync(join(folder, 'bun'), 0o755);
    const run = Bun.spawnSync([make, '--no-print-directory', 'bun'], {
        cwd: tree,
        env: { PATH: `${folder}:/usr/bin:/bin` },
    });
    return { exitCode: run.exitCode ?? -1, said: run.stderr.toString() };
}

describe('pinned', () => {
    test('refuses a Bun other than the one .bun-version pins', () => {
        // Given - a bun first on the PATH that says it is 1.4.4
        const made = madeWith('1.4.4');

        // Then - make bun refuses it, its first line naming both versions
        expect(made.exitCode).toBe(2);
        expect(made.said.split('\n')[0]).toBe(
            `refused: this host runs bun 1.4.4, and .bun-version pins ${pinned}`,
        );
    });

    test('passes the Bun .bun-version pins', () => {
        // Given - a bun first on the PATH that says it is the pinned version
        const made = madeWith(pinned);

        // Then - make bun passes in silence
        expect(made).toStrictEqual({ exitCode: 0, said: '' });
    });
});
