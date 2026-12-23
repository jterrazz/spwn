import { describe, expect, test } from 'vitest';

import { matrixOf } from '../matrix.ts';
import { clock, titled } from './titled.ts';

describe('matrix', () => {
    test('a check is named by its title in the Library, and still found by its short name', () => {
        // Given - one check, that the Library titles
        const { rows } = matrixOf([], [clock], titled);

        // Then - the row says the title and keeps its key
        expect(rows.map((row) => [row.key, row.name])).toStrictEqual([
            ['clock-synced', 'Clock check'],
        ]);
    });
});
