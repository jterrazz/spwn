import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { ceilingsFile, countsOf, held, loosened, measure } from './__setup__/ceilings.ts';
import { tree, without, written } from './__setup__/tree.ts';

const root = resolve(import.meta.dir, '../../..');

// value: the file of counts as the base branch keeps it, or nothing while the base has none yet; a base branch the
// clone lacks is a failure of the proof, never a skip.
function onBase(path: string): string | undefined {
    const base = Bun.spawnSync(
        ['git', 'rev-parse', '--verify', '--quiet', 'origin/rework/skeleton^{commit}'],
        {
            cwd: root,
        },
    );
    if (base.exitCode !== 0) {
        throw new Error(
            'origin/rework/skeleton is not in this clone: fetch it before the proof runs',
        );
    }
    const shown = Bun.spawnSync(['git', 'show', `origin/rework/skeleton:${path}`], { cwd: root });
    return shown.exitCode === 0 ? shown.stdout.toString() : undefined;
}

describe('ceilings', () => {
    test('every count of the tree stands at its line of ceilings.txt', () => {
        // Given - the counts written, and the counts of this tree
        const kept = countsOf(readFileSync(join(root, ceilingsFile), 'utf8'));
        const measured = measure(filesOnDisk(root));

        // Then - the file is read whole, and no count stands off its line
        expect(kept.refused).toStrictEqual([]);
        expect(held(kept.counts, measured)).toStrictEqual([]);
    });

    test('no count of ceilings.txt moves the wrong way from the base branch', () => {
        // Given - the counts the base branch keeps, and those of this tree
        const base = onBase(ceilingsFile);
        const now = countsOf(readFileSync(join(root, ceilingsFile), 'utf8')).counts;
        const counted = new Set(measure(filesOnDisk(root)).map((one) => one.name));
        const wrong = base === undefined ? [] : loosened(countsOf(base).counts, now, counted);

        // Then - no ceiling rose, no floor fell, none turned or left while it counts, and the debt did not grow
        expect(wrong).toStrictEqual([]);
    });

    test('a pending line added with no ceiling change, a ceiling raised and a floor lowered are each red', () => {
        // Given - the reader's attack: a line added to a list, then the file loosened by one each way
        const grownTree = tree({
            'specs/port/compared.txt': 'engine.status owed\n',
            'specs/systems/pending.txt': 'a\nb\nc\n',
        });
        const grown = measure(filesOf(grownTree));
        const standing = measure(filesOf(tree()));
        const raised = countsOf(
            written.replace('pending.txt ceiling 2', 'pending.txt ceiling 3'),
        ).counts;
        const lowered = countsOf(written.replace('compared floor 1', 'compared floor 0')).counts;
        const kept = countsOf(written).counts;

        // Then - the debt above its ceiling and the gain below its floor fail, and so does each loosened line
        expect(held(kept, grown)).toStrictEqual([
            'compared counts 0, below its floor of 1',
            'specs/systems/pending.txt counts 3, above its ceiling of 2',
        ]);
        expect(held(raised, standing)).toStrictEqual([
            'specs/systems/pending.txt counts 2: lower its ceiling of 3 to it',
        ]);
        expect(held(lowered, standing)).toStrictEqual([
            'compared counts 1: raise its floor of 0 to it',
        ]);
    });

    test('a list with no line, a line that counts nothing and a count written the wrong way are red', () => {
        // Given - an extension's own ledger with no ceiling, a stale line, and a ceiling written as a floor
        const ledgered = tree({
            'extensions/ports/specs/programs/unattested.txt': 'tailscale serve\n',
        });
        const measured = measure(filesOf(ledgered));
        const turned = written.replace('api ceiling 31', 'api floor 31');
        const kept = countsOf(`${turned}specs/gone/pending.txt ceiling 4\n`).counts;

        // Then - each is named
        expect(held(kept, measured)).toStrictEqual([
            'api is a ceiling, and ceilings.txt writes it as a floor',
            'extensions/ports/specs/programs/unattested.txt counts 1 and has no line in ceilings.txt',
            'specs/gone/pending.txt is a line of ceilings.txt that counts nothing',
        ]);
    });

    test('a count moved against the base branch is red, and one gone with what it counted is not', () => {
        // Given - the reader's attack on a base: a ceiling raised, a floor lowered, a direction turned, a line dropped while its list counts; then a line gone with its list, and a right move each way
        const base = countsOf(written).counts;
        const now = countsOf(
            [
                'api floor 31',
                'app/cli/specs/stories/pending.txt ceiling 2',
                'compared floor 0',
                'specs/architecture/baseline.txt ceiling 7',
                'specs/port/untranslated.txt ceiling 0',
                'specs/systems/pending.txt ceiling 2',
                '',
            ].join('\n'),
        ).counts;
        const counted = new Set(['api', 'compared', 'extensions/ports/specs/stories/pending.txt']);

        // Then - the four wrong moves are named, the right ones are not
        expect(loosened(base, now, counted)).toStrictEqual([
            'api turned from a ceiling into a floor',
            'the floor of compared fell from 1 to 0',
            'the ceiling of extensions/ports/specs/stories/pending.txt left ceilings.txt, and it still counts',
            'the ceiling of specs/architecture/baseline.txt rose from 6 to 7',
        ]);
    });

    test('a list renamed and grown, or a new list, cannot grow the debt from the base branch', () => {
        // Given - the reader's attack: `declared.txt` moved to `kit/declared.txt` and grown from 1 to 6, its old line gone with its file; then a new ledger whose lines another list gave up
        const base = countsOf(`${written}specs/systems/declared.txt ceiling 1\n`).counts;
        const renamed = countsOf(`${written}specs/systems/kit/declared.txt ceiling 6\n`).counts;
        const traded = countsOf(
            `${written.replace('pending.txt ceiling 2', 'pending.txt ceiling 0')}extensions/ports/specs/programs/pending.txt ceiling 3\n`,
        ).counts;
        const counted = new Set(['specs/systems/kit/declared.txt']);

        // Then - the rename is red on the sum alone, the trade within the sum is not
        expect(loosened(base, renamed, counted)).toStrictEqual([
            'the ceilings sum to 22, above the 17 of the base branch: no list, renamed or new, grows the debt',
        ]);
        expect(loosened(base, traded, counted)).toStrictEqual([]);
    });

    test('the API numbers stand outside the sum, and each is a count of its own', () => {
        // Given - the plugin API raised by one, and its file gone
        const base = countsOf(written).counts;
        const raised = countsOf(
            written.replace('plugin-api ceiling 7', 'plugin-api ceiling 8'),
        ).counts;
        const gone = filesOf(without('core/plugin/api.txt'));

        // Then - the rise is named once, not counted as debt, and a tree with no plugin API number is refused
        expect(loosened(base, raised, new Set(['plugin-api']))).toStrictEqual([
            'the ceiling of plugin-api rose from 7 to 8',
        ]);
        expect(() => measure(gone)).toThrow('core/plugin/api.txt is not in the tree');
    });

    test('the patched dependencies stand outside the sum, rise by a line alone, and are held to their lines', () => {
        // Given - patched.txt with one line kept; then the same file with two lines; then a debt raised beside it
        const kept = `${written}specs/architecture/patched.txt ceiling 1\n`;
        const base = countsOf(kept).counts;
        const risen = countsOf(
            `${written}specs/architecture/patched.txt ceiling 2\n`,
        ).counts;
        const raised = countsOf(
            `${written.replace('pending.txt ceiling 2', 'pending.txt ceiling 3')}specs/architecture/patched.txt ceiling 1\n`,
        ).counts;
        const counted = new Set(['specs/architecture/patched.txt']);
        const measured = measure(filesOf(tree({ 'specs/architecture/patched.txt': 'a\nb\n' })));

        // Then - the rise is no loosening, a debt raised beside it still is, and the count is held to its lines
        expect(loosened(base, risen, counted)).toStrictEqual([]);
        expect(loosened(base, raised, counted)).toStrictEqual([
            'the ceiling of specs/systems/pending.txt rose from 2 to 3',
            'the ceilings sum to 17, above the 16 of the base branch: no list, renamed or new, grows the debt',
        ]);
        expect(held(risen, measured)).toStrictEqual([]);
        expect(held(base, measured)).toStrictEqual([
            'specs/architecture/patched.txt counts 2, above its ceiling of 1',
        ]);
    });

    test('the floor of compared calls cannot leave while the port lives', () => {
        // Given - the port's compared calls gone, its untranslated tests still there; then both gone
        const alone = filesOf(without('specs/port/compared.txt'));
        const both = filesOf(without('specs/port/compared.txt', 'specs/port/untranslated.txt'));

        // Then - the first is refused, the second counts neither
        expect(() => measure(alone)).toThrow('specs/port/compared.txt is not in the tree while');
        expect(measure(both).map((one) => one.name)).not.toContain('compared');
    });

    test('the floor of the stories that pass counts the lines of their list, and cannot leave while the port lives', () => {
        // Given - the list gone with the port's untranslated tests still there; the list emptied; the floor lowered
        const alone = filesOf(without('specs/port/stories-passing.txt'));
        const emptied = measure(filesOf(tree({ 'specs/port/stories-passing.txt': '' })));
        const lowered = countsOf(
            written.replace('stories-passing.txt floor 1', 'stories-passing.txt floor 0'),
        ).counts;

        // Then - the first is refused, a story lost is below its floor, and a story gained is a floor to raise
        expect(() => measure(alone)).toThrow(
            'specs/port/stories-passing.txt is not in the tree while',
        );
        expect(held(countsOf(written).counts, emptied)).toStrictEqual([
            'specs/port/stories-passing.txt counts 0, below its floor of 1',
        ]);
        const standing = measure(filesOf(tree()));
        expect(held(lowered, standing)).toStrictEqual([
            'specs/port/stories-passing.txt counts 1: raise its floor of 0 to it',
        ]);
    });

    test('a folder named target, dist or testdata is skipped at a build root alone', () => {
        // Given - a list in an extension's `dist`, `target` and `testdata`, and one in the door's build folder
        const files = filesOf(
            tree({
                'extensions/ports/dist/pending.txt': 'a\n',
                'extensions/ports/target/pending.txt': 'a\n',
                'extensions/ports/testdata/pending.txt': 'a\n',
                'native/door/target/pending.txt': 'a\n',
            }),
        );

        // Then - the three in the extension count, the door's build output does not
        expect(held(countsOf(written).counts, measure(files))).toStrictEqual([
            'extensions/ports/dist/pending.txt counts 1 and has no line in ceilings.txt',
            'extensions/ports/target/pending.txt counts 1 and has no line in ceilings.txt',
            'extensions/ports/testdata/pending.txt counts 1 and has no line in ceilings.txt',
        ]);
    });

    test('a line of ceilings.txt that is no count, or a name written twice, is refused', () => {
        // Given - a line with no direction, one with a count that is no number, and a name twice
        const read = countsOf(
            'api 31\napi ceiling many\nspecs/systems/pending.txt ceiling 2\nspecs/systems/pending.txt ceiling 2\n',
        );

        // Then - each is refused with its line
        expect(read.refused).toStrictEqual([
            'ceilings.txt:1: `api 31` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:2: `api ceiling many` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:4: specs/systems/pending.txt is written twice',
        ]);
    });
});
