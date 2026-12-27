import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');

// value: the share the script counts, of the test files named or of every one.
function counting(...files: readonly string[]): number {
    const script = 'specs/architecture/ceilings/__setup__/simulated.ts';
    const { exitCode, stderr, stdout } = Bun.spawnSync([process.execPath, script, ...files], {
        cwd: root,
    });
    if (exitCode !== 0) {
        throw new Error(`the test files were not counted: ${stderr.toString()}`);
    }
    return Number(/^all: (?<share>\d+) in 100/mu.exec(stdout.toString())?.groups?.share);
}

describe('simulated', () => {
    test('the share of test files that rest on simulated programs is the one the guide says, within five in a hundred', () => {
        // Given - the number the guide gives a reader
        const guide = readFileSync(join(root, 'docs/guides/test.md'), 'utf8');
        const told = Number(
            /^About (?<share>\d+) in 100 test files\./mu.exec(guide)?.groups?.share,
        );

        // When - the test files of the tree are counted
        const counted = counting();

        // Then - the guide is near the count
        expect({ counted, near: Math.abs(counted - told) <= 5, told }).toStrictEqual({
            counted,
            near: true,
            told,
        });
    });

    test.each([
        ['loads the emulator', 'apps/engine/specs/whole/imported/imported.test.ts', 100],
        ['loads a file that writes a program', 'apps/engine/specs/whole/fleet/order.test.ts', 100],
        [
            'proves a rule alone',
            'packages/core/machine/plugin/specs/plugin/resolve/resolve.test.ts',
            0,
        ],
        [
            'draws a part of the window',
            'packages/ui/components/package/src/graphite/__tests__/button.test.tsx',
            0,
        ],
    ])('a test file that %s is counted as it should be', (_does, file, share) => {
        // Given - a file of the tree

        // When - what it loads is followed
        const got = counting(file);

        // Then - it rests on a simulated program, or not
        expect(got).toBe(share);
    });
});
