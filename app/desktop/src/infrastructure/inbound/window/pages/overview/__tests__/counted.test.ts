import { describe, expect, test } from 'vitest';

import { countOf } from '../../machines/rows.ts';
import { inOrder } from '../command.tsx';
import { checksTile, lastChecked, machinesLabel, rulesTile } from '../post.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');

describe('counted', () => {
    test('the calm verdict counts in words: nothing yet, one machine, then all of them', () => {
        // Then - none, one and three each read as a sentence, never "all 1"
        expect([inOrder(0), inOrder(1), inOrder(3)]).toStrictEqual([
            'Nothing to check yet',
            'Your machine is in order',
            'All 3 in order',
        ]);
    });

    test('the Machines head counts one machine in the singular, two in the plural', () => {
        // Then - the head's sub for one and for two
        expect([countOf(1), countOf(2)]).toStrictEqual(['1 machine', '2 machines']);
    });

    test('the Rooms button names the page for one machine, and counts them from two', () => {
        // Then - the button's label for one and for two
        expect([machinesLabel(1), machinesLabel(2)]).toStrictEqual([
            'Machines',
            'All 2 machines',
        ]);
    });

    test('nothing read says so in words: the tiles carry no figure, and the verdict no dash', () => {
        // Then - each tile its sentence, the last check a sentence until one is read
        expect(checksTile(undefined)).toStrictEqual({
            measured: false,
            said: 'The checks are not read yet.',
        });
        expect(rulesTile(undefined, undefined)).toStrictEqual({
            measured: false,
            said: 'The rules are not read yet.',
        });
        expect(lastChecked(undefined, NOW)).toBe('No check is read yet');
        expect(lastChecked(NOW - 120_000, NOW)).toBe('Last check 2 min ago');
    });
});
