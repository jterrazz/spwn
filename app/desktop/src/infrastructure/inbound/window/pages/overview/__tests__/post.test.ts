import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { checksTile, lastChecked, machinesLabel, rulesTile, verdictAge } from '../post.ts';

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

    test('a calm verdict older by its list than by its checks says when the list was read, never that it was checked', () => {
        // Given - checks read two minutes ago, the needs read now, then an hour ago
        const health = [
            {
                at: NOW - 120_000,
                checks: [],
                device: 'this-mac',
                machine: 'this-mac',
                machinefile: '',
            },
        ];
        const said = [NOW, NOW - 3_600_000].map((at) =>
            verdictAge(health, { at, kept: false, kind: 'read', value: [] }, NOW),
        );

        // Then - the checks date the first, the list the second
        expect(said[0]).toBe(`Last check 2${NB}min ago`);
        expect(said[1]).toMatch(/^List read at \d\d:00$/u);
    });
});
