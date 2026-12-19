import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { checksTile, lastChecked, machinesLabel, rulesTile } from '../post.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');

describe('post', () => {
    test('the Rooms button names the page for one machine, and counts them from two', () => {
        // Given - a fleet of one and of two
        const counts = [1, 2];

        // Then - the button's label for each
        expect(counts.map((all) => machinesLabel(all))).toStrictEqual([
            'Machines',
            'All 2 machines',
        ]);
    });

    test('nothing read says so in words: the tiles carry no figure, and the last check no dash', () => {
        // Given - no checks, no rules and no journal read, then a check read two minutes ago
        const checked = NOW - 120_000;

        // Then - each tile its sentence, the last check a sentence until one is read
        expect(checksTile(undefined)).toStrictEqual({
            measured: false,
            said: 'The checks are not read yet.',
        });
        expect(rulesTile(undefined, undefined, NOW)).toStrictEqual({
            measured: false,
            said: 'The rules are not read yet.',
        });
        expect(lastChecked(undefined, NOW)).toBe('No check is read yet');
        expect(lastChecked(checked, NOW)).toBe(`Last check 2${NB}min ago`);
    });
});
