import { afterEach, describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { ubuntu } from '../__setup__/kit.ts';
import { refusal } from '../__setup__/proof.ts';
import { settled } from '../__setup__/settle.ts';
import { pinned, world } from '../__setup__/world.ts';

const tree = join(import.meta.dir, '..', '..', '..');
const oracle = join(tree, '.artifacts', 'go', 'spwn');

function told(
    binary: string,
    cwd: string,
    env: Record<string, string>,
    args: string[],
): { exit: number; stderr: string } {
    const done = Bun.spawnSync([binary, ...args], { cwd, env });
    return { exit: done.exitCode, stderr: done.stderr.toString() };
}

describe('oracle', () => {
    afterEach(settled);

    test('the Go oracle built as it ships runs its programs through a world, and its pinned ones past it', async () => {
        // Given - the oracle built, its engine opened on a world of Ubuntu alone, and a source added over https
        const linux = await world(ubuntu(), { built: true });
        if (!existsSync(oracle)) {
            expect(Bun.spawnSync(['make', 'skeleton-build'], { cwd: tree }).exitCode).toBe(0);
        }
        const env = { HOME: linux.home, PATH: linux.path };
        const engine = Bun.spawn([oracle, 'internal', 'engine'], {
            cwd: linux.home,
            env,
            stderr: 'ignore',
            stdin: 'pipe',
            stdout: 'ignore',
        });
        let opened = false;
        for (let tries = 0; tries < 100 && !opened; tries += 1) {
            opened = told(oracle, linux.home, env, ['status']).exit === 0;
            await Bun.sleep(opened ? 0 : 100);
        }
        const added = told(oracle, linux.home, env, [
            'sources',
            'add',
            'crew',
            'https://example.invalid/crew.git',
        ]);
        await engine.stdin.end();
        await engine.exited;
        const ssh = Bun.spawnSync([pinned[0] ?? '', '-V'], { env });

        // Then - its git clone reached the world and was refused there, and the pinned ssh ran the host's own unseen
        expect([
            opened,
            added.exit,
            added.stderr.includes('nobody has proven what `git -c core.hooksPath=/dev/null'),
        ]).toStrictEqual([true, 1, true]);
        expect(refusal(() => linux.close())).toStartWith(
            'a fake system refused 1 run: nobody has proven what `git -c core.hooksPath=/dev/null',
        );
        expect([ssh.exitCode, ssh.stderr.toString().startsWith('OpenSSH')]).toStrictEqual([
            0,
            true,
        ]);
    }, 300_000);
});
