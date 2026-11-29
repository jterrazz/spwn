import { describe, expect, test } from 'vitest';

import type { Block, Tile } from '../../../../application/page/document.ts';
import { overviewOf } from '../overview.ts';

function part(word: string, given: Readonly<Record<string, unknown>>): unknown {
    return { Bytes: 0, Counted: false, Key: '', N: 0, Of: 0, Word: word, ...given };
}

function summarised(lines: readonly unknown[]): unknown {
    return { Summary: { Engine: 'running', Lines: lines, Needs: [], VMs: [] } };
}

function blocked<Kind extends Block['kind']>(
    out: unknown,
    kind: Kind,
): Extract<Block, { kind: Kind }> {
    const found = overviewOf(out, undefined, undefined, undefined).blocks.find(
        (block): block is Extract<Block, { kind: Kind }> => block.kind === kind,
    );
    if (found === undefined) {
        throw new Error(`the page holds no ${kind}`);
    }
    return found;
}

function disk(out: unknown): Tile | undefined {
    return blocked(out, 'tiles').tiles.find((tile) => tile.title === 'Disk');
}

describe('overview', () => {
    test('a part the engine marks counted and gives no count for is not read, and says why', () => {
        // Given - a running engine whose line of apps holds a counted part with no count
        const out = summarised([
            {
                Parts: [{ Counted: true, Key: 'not-installed', Word: 'not installed' }],
                Section: 'apps',
            },
        ]);

        // When - the page is mapped
        const { briefs } = blocked(out, 'briefs');

        // Then - the brief says it was not read and why, and no zero stands for the count
        expect(briefs).toStrictEqual([
            { says: 'not installed: Not read, the engine gave no count', title: 'Apps' },
        ]);
    });

    test('a disk whose first part carries no bytes is not read, and says the engine gave no size', () => {
        // Given - a running engine whose line of disk leads with a part of zero bytes
        const out = summarised([{ Parts: [part('free', {})], Section: 'disk' }]);

        // When - the page is mapped
        const tile = disk(out);

        // Then - the tile holds no figure, says it was not read, and why
        expect(tile).toStrictEqual({
            line: 'The engine gave no size.',
            reads: { figure: undefined, kind: 'said', words: 'Not read' },
            series: undefined,
            title: 'Disk',
        });
    });

    test('a part of the disk with no bytes counted is not read on a running engine, beside the parts that were', () => {
        // Given - a running engine whose disk is sized, with one part of zero bytes and one counted
        const out = summarised([
            {
                Parts: [
                    part('free', { Bytes: 388_000_000_000 }),
                    part('can rebuild', {}),
                    part('misplaced', { Counted: true, N: 1 }),
                ],
                Section: 'disk',
            },
        ]);

        // When - the page is mapped
        const tile = disk(out);

        // Then - the size is said, the part with no bytes is not read and says why, and the count stands
        expect(tile).toMatchObject({
            line: 'can rebuild: Not read, the engine gave no size · 1 misplaced',
            reads: { figure: '388', words: 'GB free' },
        });
    });

    test('a word of a line that is no line of sizes stands alone, with no size asked of it', () => {
        // Given - a running engine whose line of settings holds a plain word
        const out = summarised([{ Parts: [part('set by Machines', {})], Section: 'settings' }]);

        // When - the page is mapped
        const { briefs } = blocked(out, 'briefs');

        // Then - the brief is the engine's word as it is
        expect(briefs).toStrictEqual([{ says: 'set by Machines', title: 'Settings' }]);
    });
});
