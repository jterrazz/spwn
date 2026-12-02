import { filesOf } from '../../__setup__/files.ts';
import { countsOf, loosened, measure } from './__setup__/ceilings.ts';
import { foundLines, foundMark } from './__setup__/found.ts';
import type { Ledgers } from './__setup__/found.ts';
import { divergenceRows, tree, written } from './__setup__/tree.ts';

// value: the base's ledgers, holding `TestA` alone.
const base: Ledgers = {
    divergences: divergenceRows,
    untranslated: 'a_test.go::TestA owed by T1-HOST: why\n',
};

// value: a tree adding one OWED line of a Go test that exists and no ledger held, followed by the words handed.
function added(mark: string): Readonly<Record<string, string>> {
    return tree({
        '__legacy__/go/f/f_test.go': 'package f\n\nfunc TestFound(t *testing.T) {}\n',
        'specs/port/untranslated.txt': `a_test.go::TestA owed by T1-HOST: why\n__legacy__/go/f/f_test.go::TestFound owed by T2-CORE: why${mark}\n`,
    });
}

const raisedText = written.replace(
    'untranslated.txt:tests ceiling 1',
    'untranslated.txt:tests ceiling 2',
);

// value: the counts the tree stands at, by name.
const standing = measure(filesOf(tree()));
const counted = new Set(standing.map((one) => one.name));

// value: what the rise of the tests ceiling is refused for, in a tree that adds the line with the words handed.
function judged(mark: string): readonly string[] {
    const excused = foundLines(filesOf(added(mark)), base);
    return loosened(countsOf(written).counts, countsOf(raisedText).counts, counted, excused);
}

describe('found', () => {
    test('the tests ceiling rises by an OWED line found in no ledger, and by no line without the mark', () => {
        // Given - one OWED line of a Go test that exists and no ledger held, once with the mark, once without
        const withMark = `, ${foundMark}`;

        // When - each rise of the tests ceiling by one is judged against the base
        const marked = judged(withMark);
        const unmarked = judged('');

        // Then - the marked line excuses its rise; the unmarked one is refused, and the sum with it
        expect(marked).toStrictEqual([]);
        expect([unmarked[0], unmarked[1]?.startsWith('the ceilings sum to ')]).toStrictEqual([
            'the ceiling of specs/port/untranslated.txt:tests rose from 1 to 2',
            true,
        ]);
    });
});
