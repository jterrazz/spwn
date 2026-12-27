import { describe, expect, test } from 'vitest';

import { aroundIn, fleetOf } from '../../../overlays/__tests__/world.ts';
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

    test('each column is dated by the checks of its own computer', () => {
        // Given - a Mac and one of its machines, read an hour apart
        const { devices } = aroundIn(fleetOf()).view;
        const mac = devices.find((one) => one.local)?.id ?? '';
        const health = [
            { ...clock, at: 3_600_000, machine: mac },
            { ...clock, at: 7_200_000, machine: 'domekitchen-linux' },
        ];
        const dated = matrixOf(devices, health, [])
            .groups.flatMap(({ columns }) => columns)
            .filter(({ at }) => at !== undefined);

        // Then - neither borrows the instant of the other
        expect(dated.map(({ at, id }) => [id, at])).toStrictEqual([
            [mac, 3_600_000],
            ['domekitchen-linux', 7_200_000],
        ]);
    });
});
