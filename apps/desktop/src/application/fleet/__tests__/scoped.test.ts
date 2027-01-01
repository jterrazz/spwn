import { describe, expect, test } from 'vitest';

import { givenBy, grantedSaid, PROTECTED } from '../scoped.ts';

describe('scoped', () => {
    test('a file says in plain words what it gives, beside the name of each scope', () => {
        // Given - a file that gives all there is
        const said = givenBy({ protection: true, scopes: ['machines:manage'] });

        // Then - the words come first, and the name can be found in the file
        expect(said).toStrictEqual([
            { detail: 'machines:manage', title: 'May create, change and delete machines' },
            PROTECTED,
        ]);
    });

    test('a look, which every machine has, is no gift', () => {
        // Given - a file that gives a look alone, and no protection
        const said = givenBy({ protection: false, scopes: ['machines:view'] });

        // Then - nothing is named
        expect(said).toStrictEqual([]);
    });

    test('a scope this window has no words for is still named, each on its own', () => {
        // Given - a file of a later Spwn, with two scopes unknown here
        const said = givenBy({ protection: false, scopes: ['machines:fly', 'files:read'] });

        // Then - none is dropped, and each keeps the word the file holds
        const title = 'May ask something else of Spwn';
        expect(said).toStrictEqual([
            { detail: 'machines:fly', title },
            { detail: 'files:read', title },
        ]);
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
