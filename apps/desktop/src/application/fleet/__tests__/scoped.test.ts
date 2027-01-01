import { describe, expect, test } from 'vitest';

import type { Composed } from '../composed.ts';
import { givenBy, grantedSaid, PROTECTED } from '../scoped.ts';

const file = (names: readonly string[], held = false): Composed => ({
    faults: [],
    file: 'web',
    others: [],
    packs: [],
    parents: [],
    plugins: [],
    protection: { from: 'web', held },
    scopes: { from: 'web', names },
    writable: true,
});

describe('scoped', () => {
    test('a file says in plain words what it gives, beside the name of each scope', () => {
        // Given - a file that gives all there is
        const said = givenBy(file(['machines:manage'], true));

        // Then - the words come first, and the name can be found in the file
        expect(said).toStrictEqual([
            { detail: 'machines:manage', title: 'May create, change and delete machines' },
            PROTECTED,
        ]);
    });

    test('a look, which every machine has, is no gift', () => {
        // Given - a file that gives a look alone, and no protection
        const said = givenBy(file(['machines:view']));

        // Then - nothing is named
        expect(said).toStrictEqual([]);
    });

    test('a scope nobody could read is never said as none', () => {
        // Given - a machine whose scope is unknown, and one given nothing
        const said = [
            grantedSaid({ protection: false, scope: 'unknown' }),
            grantedSaid({ protection: false }),
        ];

        // Then - only the second is silent
        expect(said).toStrictEqual([
            [{ detail: 'Spwn could not read it', title: 'What it may ask of Spwn is unknown' }],
            [],
        ]);
    });
});
