import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { onBase } from '../../__setup__/branch.ts';
import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { ceilingsFile, countsOf, held, loosened, measure } from '../__setup__/ceilings.ts';
import { unformed } from '../__setup__/debts.ts';
import { tree, without, written } from './__setup__/tree.ts';

const root = resolve(import.meta.dir, '../../..');

describe('ceilings', () => {
    test('every count of the tree stands at its line of ceilings.txt', () => {
        // Given - the counts written, and the counts of this tree
        const kept = countsOf(readFileSync(join(root, ceilingsFile), 'utf8'));
        const measured = measure(filesOnDisk(root));

        // Then - the file is read whole, and no count stands off its line
        expect(kept.refused).toStrictEqual([]);
        expect(held(kept.counts, measured)).toStrictEqual([]);
    });

    test('no count of ceilings.txt moves the wrong way from main', () => {
        // Given - the counts main keeps, and those of this tree
        const base = onBase(ceilingsFile);
        const now = countsOf(readFileSync(join(root, ceilingsFile), 'utf8')).counts;
        const counted = new Set(measure(filesOnDisk(root)).map((one) => one.name));
        const wrong = base === undefined ? [] : loosened(countsOf(base).counts, now, counted);

        // Then - no ceiling rose but by lines carrying their form, no floor fell, none turned or left while it counts, and the debt did not grow
        expect(wrong).toStrictEqual([]);
        expect(unformed(filesOnDisk(root))).toStrictEqual([]);
    });

    test('a pending line added with no ceiling change, a ceiling raised and a floor lowered are each red', () => {
        // Given - the reader's attack: a line added to a list, then the file loosened by one each way
        const grownTree = tree({
            'specs/stories/passing.txt': '',
            'packages/test/systems/pending.txt': 'a\nb\nc\n',
        });
        const grown = measure(filesOf(grownTree));
        const standing = measure(filesOf(tree()));
        const raised = countsOf(
            written.replace('pending.txt ceiling 2', 'pending.txt ceiling 3'),
        ).counts;
        const lowered = countsOf(
            written.replace('passing.txt floor 1', 'passing.txt floor 0'),
        ).counts;
        const kept = countsOf(written).counts;

        // Then - the debt above its ceiling and the gain below its floor fail, and so does each loosened line
        expect(held(kept, grown)).toStrictEqual([
            'packages/test/systems/pending.txt counts 3, above its ceiling of 2',
            'specs/stories/passing.txt counts 0, below its floor of 1',
        ]);
        expect(held(raised, standing)).toStrictEqual([
            'packages/test/systems/pending.txt counts 2: lower its ceiling of 3 to it',
        ]);
        expect(held(lowered, standing)).toStrictEqual([
            'specs/stories/passing.txt counts 1: raise its floor of 0 to it',
        ]);
    });

    test('a list with no line, a line that counts nothing and a count written the wrong way are red', () => {
        // Given - an extension's own ledger with no ceiling, a stale line, and a ceiling written as a floor
        const ledgered = tree({
            'packages/extensions/machines/ports/specs/programs/unattested.txt': 'tailscale serve\n',
        });
        const measured = measure(filesOf(ledgered));
        const turned = written.replace('baseline.txt ceiling 6', 'baseline.txt floor 6');
        const kept = countsOf(`${turned}specs/gone/pending.txt ceiling 4\n`).counts;

        // Then - each is named
        expect(held(kept, measured)).toStrictEqual([
            'packages/extensions/machines/ports/specs/programs/unattested.txt counts 1 and has no line in ceilings.txt',
            'specs/architecture/baseline.txt is a ceiling, and ceilings.txt writes it as a floor',
            'specs/gone/pending.txt is a line of ceilings.txt that counts nothing',
        ]);
    });

    test('a count moved against the base branch is red, and one gone with what it counted is not', () => {
        // Given - the reader's attack on a base: a ceiling raised, a floor lowered, a direction turned, a line dropped while its list counts; then a line gone with its list, and a right move each way
        const base = countsOf(`${written}told floor 1\n`).counts;
        const now = countsOf(
            [
                'apps/cli/specs/stories/pending.txt ceiling 2',
                'specs/architecture/baseline.txt ceiling 7',
                'specs/stories/passing.txt ceiling 1',
                'packages/test/systems/pending.txt ceiling 2',
                'told floor 0',
                '',
            ].join('\n'),
        ).counts;
        const counted = new Set([
            'told',
            'packages/extensions/machines/ports/specs/stories/pending.txt',
        ]);

        // Then - the four wrong moves are named, the right ones are not
        expect(loosened(base, now, counted)).toStrictEqual([
            'the ceiling of packages/extensions/machines/ports/specs/stories/pending.txt left ceilings.txt, and it still counts',
            'the ceiling of specs/architecture/baseline.txt rose from 6 to 7',
            'specs/stories/passing.txt turned from a floor into a ceiling',
            'the floor of told fell from 1 to 0',
        ]);
    });

    test('a list renamed and grown, or a new list, cannot grow the debt from the base branch', () => {
        // Given - the reader's attack: `declared.txt` moved to `kit/declared.txt` and grown from 1 to 6, its old line gone with its file; then a new ledger whose lines another list gave up
        const base = countsOf(`${written}packages/test/systems/declared.txt ceiling 1\n`).counts;
        const renamed = countsOf(
            `${written}packages/test/systems/kit/declared.txt ceiling 6\n`,
        ).counts;
        const traded = countsOf(
            `${written.replace('pending.txt ceiling 2', 'pending.txt ceiling 0')}packages/extensions/machines/ports/specs/programs/pending.txt ceiling 3\n`,
        ).counts;
        const counted = new Set(['packages/test/systems/kit/declared.txt']);

        // Then - the rename is red on the sum alone, the trade within the sum is not
        expect(loosened(base, renamed, counted)).toStrictEqual([
            'the ceilings sum to 21, above the 16 of the base branch: no list, renamed or new, grows the debt',
        ]);
        expect(loosened(base, traded, counted)).toStrictEqual([]);
    });

    test('the patched dependencies are DIVERGENT too: outside the sum, risen by a line alone, and held to their lines', () => {
        // Given - patched.txt with one line kept; then the same file with two lines; then a debt raised beside it
        const kept = `${written}specs/architecture/patched.txt ceiling 1\n`;
        const base = countsOf(kept).counts;
        const risen = countsOf(`${written}specs/architecture/patched.txt ceiling 2\n`).counts;
        const raised = countsOf(
            `${written.replace('pending.txt ceiling 2', 'pending.txt ceiling 3')}specs/architecture/patched.txt ceiling 1\n`,
        ).counts;
        const counted = new Set(['specs/architecture/patched.txt']);
        const measured = measure(filesOf(tree({ 'specs/architecture/patched.txt': 'a\nb\n' })));

        // Then - the rise is no loosening, a debt raised beside it still is, and the count is held to its lines
        expect(loosened(base, risen, counted)).toStrictEqual([]);
        expect(loosened(base, raised, counted)).toStrictEqual([
            'the ceiling of packages/test/systems/pending.txt rose from 2 to 3',
            'the ceilings sum to 16, above the 15 of the base branch: no list, renamed or new, grows the debt',
        ]);
        expect(held(risen, measured)).toStrictEqual([]);
        expect(held(base, measured)).toStrictEqual([
            'specs/architecture/patched.txt counts 2, above its ceiling of 1',
        ]);
    });

    test('the floor of the stories that pass counts the lines of their list, and cannot leave', () => {
        // Given - the list gone; the list emptied; the floor lowered
        const alone = filesOf(without('specs/stories/passing.txt'));
        const emptied = measure(filesOf(tree({ 'specs/stories/passing.txt': '' })));
        const lowered = countsOf(
            written.replace('passing.txt floor 1', 'passing.txt floor 0'),
        ).counts;

        // Then - the first is refused, a story lost is below its floor, and a story gained is a floor to raise
        expect(() => measure(alone)).toThrow('specs/stories/passing.txt is not in the tree');
        expect(held(countsOf(written).counts, emptied)).toStrictEqual([
            'specs/stories/passing.txt counts 0, below its floor of 1',
        ]);
        const standing = measure(filesOf(tree()));
        expect(held(lowered, standing)).toStrictEqual([
            'specs/stories/passing.txt counts 1: raise its floor of 0 to it',
        ]);
    });

    test('a folder named target, dist or testdata is skipped at a build root alone', () => {
        // Given - a list in an extension's `dist`, `target` and `testdata`, and one in the door's build folder
        const files = filesOf(
            tree({
                'packages/extensions/machines/ports/dist/pending.txt': 'a\n',
                'packages/extensions/machines/ports/target/pending.txt': 'a\n',
                'packages/extensions/machines/ports/testdata/pending.txt': 'a\n',
                'packages/native/door/target/pending.txt': 'a\n',
            }),
        );

        // Then - the three in the extension count, the door's build output does not
        expect(held(countsOf(written).counts, measure(files))).toStrictEqual([
            'packages/extensions/machines/ports/dist/pending.txt counts 1 and has no line in ceilings.txt',
            'packages/extensions/machines/ports/target/pending.txt counts 1 and has no line in ceilings.txt',
            'packages/extensions/machines/ports/testdata/pending.txt counts 1 and has no line in ceilings.txt',
        ]);
    });

    test('a line of ceilings.txt that is no count, or a name written twice, is refused', () => {
        // Given - a line with no direction, one with a count that is no number, and a name twice
        const read = countsOf(
            'compared 31\ncompared ceiling many\npackages/test/systems/pending.txt ceiling 2\npackages/test/systems/pending.txt ceiling 2\n',
        );

        // Then - each is refused with its line
        expect(read.refused).toStrictEqual([
            'ceilings.txt:1: `compared 31` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:2: `compared ceiling many` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:4: packages/test/systems/pending.txt is written twice',
        ]);
    });
});
