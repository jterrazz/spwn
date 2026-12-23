import { debtsOf, owed } from '../__setup__/bites.ts';

const debts = debtsOf('I-04 a.ts 2 T5-DESKTOP the window reaches the components by their path\n');

describe('baseline', () => {
    test('a crossing the baseline owes is kept', () => {
        // Given - the two crossings the line owes
        const verdict = { 'I-04': ['a.ts: one', 'a.ts: two'] };

        // Then - nothing is refused
        expect(owed(verdict, debts)).toStrictEqual([]);
    });

    test('a crossing with no line, or beyond its count, is refused in the words of its rule', () => {
        // Given - a third crossing of the file, and one of a file the baseline does not name
        const verdict = {
            'I-04': ['a.ts: one', 'a.ts: two', 'a.ts: three'],
            'I-10': ['b.ts: one'],
        };

        // Then - both are refused
        expect(owed(verdict, debts)).toStrictEqual([
            'I-04 a.ts: 3 crossings, and the baseline owes 2: one; two; three',
            'I-10 b.ts: 1 crossings, and the baseline owes 0: one',
        ]);
    });

    test('a line whose crossings fell is stale', () => {
        // Given - one crossing left of the two the line owes
        const verdict = { 'I-04': ['a.ts: one'] };

        // Then - the line is refused until it is lowered
        expect(owed(verdict, debts)).toStrictEqual([
            'I-04 a.ts: the baseline owes 2, and 1 are left: its line is stale',
        ]);
    });
});
