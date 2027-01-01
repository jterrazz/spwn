import { describe, expect, test } from 'vitest';

import { openedOf } from '../folders.ts';

// value: each refusal is read from the line of the real engine in specs/architecture/contracts/folders.test.ts.
describe('folders', () => {
    test('a folder chosen is open under its own name, and none chosen says nothing', () => {
        // Given - the engine's answer, and a panel closed without a choice
        const answer = { name: 'ete-de-jean', path: '/Users/you/Été de Jean' };

        // When - each is read
        const read = [openedOf(JSON.stringify({ answer }), 'Spwn'), openedOf(null, 'Spwn')];

        // Then - opened by the name it has on the disk, then cancelled
        expect(read).toStrictEqual([
            { name: 'Été de Jean', state: 'opened' },
            { state: 'cancelled' },
        ]);
    });

    test('a line of no shape is a refusal that says so', () => {
        // Given - what is not a line of the engine

        // When - each is read
        const read = ['nothing of a shape', '{}', 4].map((one) => openedOf(one, 'Spwn Next'));

        // Then - never an opened folder, and the app is called by its own name
        expect(new Set(read.map((one) => JSON.stringify(one)))).toStrictEqual(
            new Set([
                JSON.stringify({
                    state: 'refused',
                    why: 'Spwn Next could not tell whether the folder opened',
                }),
            ]),
        );
    });
});
