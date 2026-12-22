import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { heldFolder } from '../../../packages/test/run/folder.ts';
import { onBase } from '../../__setup__/branch.ts';

const made: string[] = [];

afterAll(() => {
    for (const at of made) {
        rmSync(at, { force: true, recursive: true });
    }
});

function git(at: string, ...argv: readonly string[]): string {
    const named = ['-c', 'user.name=proof', '-c', 'user.email=proof@example.invalid'];
    const ran = Bun.spawnSync(['git', ...named, ...argv], { cwd: at });
    if (ran.exitCode !== 0) {
        throw new Error(ran.stderr.toString());
    }
    return ran.stdout.toString().trim();
}

// value: an empty clone of the proof's own.
function cloned(): string {
    const at = heldFolder('branch');
    made.push(at);
    git(at, 'init', '--quiet', '--initial-branch', 'lot');
    return at;
}

function committed(at: string, limit: string): string {
    writeFileSync(join(at, 'limits.txt'), limit);
    git(at, 'add', '.');
    git(at, 'commit', '--quiet', '-m', limit);
    return git(at, 'rev-parse', 'HEAD');
}

describe('branch', () => {
    test('a limit is read where the branch last took main, and as main lowered it once main is merged', () => {
        // Given - a branch cut where main allowed 5, which writes 6, while main went down to 3
        const at = cloned();
        const cut = committed(at, '5');
        const lowered = committed(at, '3');
        git(at, 'update-ref', 'refs/remotes/origin/main', lowered);
        git(at, 'reset', '--quiet', '--hard', cut);
        committed(at, '6');
        const before = onBase('limits.txt', at);

        // When - it merges main and keeps its own limit
        git(at, 'merge', '--quiet', '-s', 'ours', '-m', 'main', 'origin/main');

        // Then - it is judged by 5 before, by 3 after, and a file main never held has no limit
        expect([before, onBase('limits.txt', at), onBase('none.txt', at)]).toStrictEqual([
            '5',
            '3',
            undefined,
        ]);
    });

    test('a clone that holds no main fails the proof', () => {
        // Given - a clone with no origin/main
        const at = cloned();
        committed(at, '5');

        // Then - nothing is read as unlimited
        expect(() => onBase('limits.txt', at)).toThrow('origin/main');
    });
});
