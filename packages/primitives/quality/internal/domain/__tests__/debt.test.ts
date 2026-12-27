import { owed } from '../debt.ts';

const baseline = 'T-02 a_test.go 2 S3-04 a timing proof\n';
const form = 'a debt is `<rule> <file> <count> <lot> <reason>`';

function refusal(text: string): string {
    try {
        owed(text);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('debt', () => {
    test('testADebtIsALineThatNamesARuleAFileHowManyTimesItsOwnerAndWhy', () => {
        // Given - a baseline of two debts, and seven lines that are no debt
        const read = owed(
            'T-02 core/a_test.go 3 S3-04 a timing proof\n\nT-05 core/b_test.go 1 S4-09a a model of a system\n',
        );
        const refused: readonly (readonly [string, string])[] = [
            ['T-02 core/a_test.go\n', `line 1: ${form}`],
            ['T-02 core/a_test.go 3\n', `line 1: ${form}`],
            ['T-02 core/a_test.go 3 S3-04\n', `line 1: ${form}`],
            [
                'T-02 core/a_test.go zero S3-04 why\n',
                'line 1: the count of a debt is a number above zero',
            ],
            [
                'T-02 core/a_test.go 0 S3-04 why\n',
                'line 1: the count of a debt is a number above zero',
            ],
            [
                'T-02 core/a_test.go 1 later why\n',
                'line 1: the owner of a debt is a lot, as `S4-09`',
            ],
            [
                'T-02 b 1 S3-04 why\nT-02 b 2 S3-04 why\n',
                'line 2: the debt of T-02 in b is written twice',
            ],
        ];

        // When - each is read

        // Then - the two debts are read, and each other line is refused in its sentence
        expect(read.size).toBe(2);
        expect(refused.map(([text]) => refusal(text))).toStrictEqual(
            refused.map(([, says]) => says),
        );
    });

    test('testADebtHoldsTheFindingsItNamesAndNoOthers', () => {
        // Given - a file that owes two crossings of a rule, and three findings
        const debts = owed(baseline);
        const said = ['a_test.go:3: one', 'a_test.go:9: two', 'b_test.go:1: three'];

        // When - the findings of that rule are settled, and the findings of another rule
        const own = debts.settle('T-02', said);
        const other = debts.settle('T-05', said);

        // Then - the file that owes is held, and a debt of another rule holds nothing
        expect(own).toStrictEqual(['b_test.go:1: three']);
        expect(other).toStrictEqual(said);
    });

    test('testADebtThatGrowsIsNoDebtAndOneThatShrinksIsStale', () => {
        // Given - a baseline of two files, and the findings of each way a debt moves
        const debts = owed(`${baseline}T-02 c_test.go 1 S3-04 a timing proof\n`);
        const grown = [
            'a_test.go:3: one',
            'a_test.go:9: two',
            'a_test.go:12: three',
            'c_test.go:1: x',
        ];
        const shrunk = ['a_test.go:3: one', 'c_test.go:1: x'];
        const gone = ['a_test.go:3: one', 'a_test.go:9: two'];

        // When - each is settled
        const settled = [grown, shrunk, gone].map((said) => debts.settle('T-02', said));

        // Then - a file that owes more than it said answers its findings, and a debt that shrank or was paid is stale
        expect(settled).toStrictEqual([
            grown.slice(0, 3),
            ['baseline.txt: T-02 a_test.go owes 2 and 1 remains: write 1'],
            ['baseline.txt: T-02 c_test.go owes 1 and none remains: delete the line'],
        ]);
    });

    test('testADebtHoldsAFileOnlyWhileItSaysNoMoreThanItOwes', () => {
        // Given - a file that owes two crossings
        const debts = owed(baseline);
        const asked = [
            ['T-02', 'a_test.go', 1],
            ['T-02', 'a_test.go', 2],
            ['T-02', 'a_test.go', 3],
            ['T-02', 'b_test.go', 1],
            ['T-05', 'a_test.go', 1],
        ] as const;

        // When - each rule, file and count is asked
        const held = asked.map(([id, file, said]) => debts.holds(id, file, said));

        // Then - only a count within what it owes is held
        expect(held).toStrictEqual([true, true, false, false, false]);
    });
});
