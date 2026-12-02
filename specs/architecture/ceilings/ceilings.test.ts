import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { ceilingsFile, countsOf, held, loosened, measure } from './__setup__/ceilings.ts';
import { mayRise, unformed } from './__setup__/debts.ts';
import { foundLines } from './__setup__/found.ts';
import { untranslated } from './__setup__/port.ts';
import { divergenceRows, tree, without, written } from './__setup__/tree.ts';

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
        const found = foundLines(filesOnDisk(root), {
            divergences: onBase('specs/port/divergences.md') ?? '',
            untranslated: onBase(untranslated) ?? '',
        });
        const wrong =
            base === undefined ? [] : loosened(countsOf(base).counts, now, counted, found);

        // Then - no ceiling rose but by lines carrying their form, no floor fell, none turned or left while it counts, and the debt did not grow
        expect(wrong).toStrictEqual([]);
        expect(unformed(filesOnDisk(root))).toStrictEqual([]);
    });

    test('a pending line added with no ceiling change, a ceiling raised and a floor lowered are each red', () => {
        // Given - the reader's attack: a line added to a list, then the file loosened by one each way
        const grownTree = tree({
            'specs/port/compared.txt': 'engine.status owed\n',
            'packages/test/systems/pending.txt': 'a\nb\nc\n',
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
            'packages/test/systems/pending.txt counts 3, above its ceiling of 2',
        ]);
        expect(held(raised, standing)).toStrictEqual([
            'packages/test/systems/pending.txt counts 2: lower its ceiling of 3 to it',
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
                'specs/port/untranslated.txt:tests ceiling 0',
                'packages/test/systems/pending.txt ceiling 2',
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
        const base = countsOf(`${written}packages/test/systems/declared.txt ceiling 1\n`).counts;
        const renamed = countsOf(
            `${written}packages/test/systems/kit/declared.txt ceiling 6\n`,
        ).counts;
        const traded = countsOf(
            `${written.replace('pending.txt ceiling 2', 'pending.txt ceiling 0')}extensions/ports/specs/programs/pending.txt ceiling 3\n`,
        ).counts;
        const counted = new Set(['packages/test/systems/kit/declared.txt']);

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

    test('the untranslated ceiling is two counts, call lines and test lines, so a call declared frees no slot for a test', () => {
        // Given - the reader's attack: one call line owed where there was none, and a second test line; then a base whose call line went for a test line
        const grown = measure(
            filesOf(
                tree({
                    'specs/port/untranslated.txt':
                        'call::a.b owed by T1-X: why\na_test.go::TestA owed by T1-HOST: why\na_test.go::TestC owed by T1-HOST: why\n',
                }),
            ),
        );
        const base = countsOf(
            written.replace('untranslated.txt:calls ceiling 0', 'untranslated.txt:calls ceiling 1'),
        ).counts;
        const traded = countsOf(
            written.replace('untranslated.txt:tests ceiling 1', 'untranslated.txt:tests ceiling 2'),
        ).counts;
        const counted = new Set(grown.map((one) => one.name));

        // Then - each count is held by itself, and the trade is the test ceiling rising, whatever the sum
        expect(held(countsOf(written).counts, grown)).toStrictEqual([
            'specs/port/untranslated.txt:calls counts 1, above its ceiling of 0',
            'specs/port/untranslated.txt:tests counts 2, above its ceiling of 1',
        ]);
        expect(loosened(base, traded, counted)).toStrictEqual([
            'the ceiling of specs/port/untranslated.txt:tests rose from 1 to 2',
        ]);
    });

    test('a debt owed never rises, a line dropped and a Go test excused may, each written at its count and outside the debt sum', () => {
        // Given - the tree's one Go test named by two rows beside a TypeScript test; a line dropped and a row excusing a second Go test added; the four kinds each raised by one from the base; the file of rows gone while the port lives
        const standing = measure(filesOf(tree()));
        const grown = measure(
            filesOf(
                tree({
                    'specs/port/divergences.md': `${divergenceRows}| \`d\` | x | y | \`PLAN-TS-2026-12-01.md\` section 10, amendment 38 | \`c_test.go\` › TestC |\n`,
                    'specs/port/untranslated.txt':
                        'a_test.go::TestA owed by T1-HOST: why\na_test.go::TestD dropped by DECISIONS "the vision wins over the Go": no place\n',
                }),
            ),
        );
        const raised = countsOf(
            written
                .replace('untranslated.txt:calls ceiling 0', 'untranslated.txt:calls ceiling 1')
                .replace('untranslated.txt:tests ceiling 1', 'untranslated.txt:tests ceiling 2')
                .replace('untranslated.txt:dropped ceiling 0', 'untranslated.txt:dropped ceiling 1')
                .replace('divergences.md:go-tests ceiling 1', 'divergences.md:go-tests ceiling 2'),
        ).counts;
        const gone = filesOf(without('specs/port/divergences.md'));

        // Then - one Go test counted; the two that may rise are held to their written count; only OWED is refused its rise, and the sum does not move
        expect(
            standing.find((one) => one.name === 'specs/port/divergences.md:go-tests')?.count,
        ).toBe(1);
        expect(held(countsOf(written).counts, grown)).toStrictEqual([
            'specs/port/divergences.md:go-tests counts 2, above its ceiling of 1',
            'specs/port/untranslated.txt:dropped counts 1, above its ceiling of 0',
        ]);
        const counted = new Set(grown.map((one) => one.name));
        expect(loosened(countsOf(written).counts, raised, counted)).toStrictEqual([
            'the ceiling of specs/port/untranslated.txt:calls rose from 0 to 1',
            'the ceiling of specs/port/untranslated.txt:tests rose from 1 to 2',
            'the ceilings sum to 18, above the 16 of the base branch: no list, renamed or new, grows the debt',
        ]);
        expect(() => measure(gone)).toThrow('specs/port/divergences.md is not in the tree while');
    });

    test('a line dropped that cites no section, or a row excusing a Go test that follows no decision, is refused', () => {
        // Given - the tree as written, then a line dropped by no section, a row excusing a Go test asked by nothing cited, one citing the plan with no section or amendment, and one citing an amendment alone
        const sound = unformed(filesOf(tree()));
        const loose = unformed(
            filesOf(
                tree({
                    'specs/port/divergences.md': `${divergenceRows}| \`d\` | x | y | a reader | \`c_test.go\` › TestC |\n| \`f\` | x | y | \`PLAN-TS-2026-12-01.md\`, somewhere | \`f_test.go\` › TestF |\n| \`g\` | x | y | amendment 38 | \`g_test.go\` › TestG |\n`,
                    'specs/port/untranslated.txt':
                        'a_test.go::TestA owed by T1-HOST: why\na_test.go::TestD dropped by the vision: no place\n',
                }),
            ),
        );

        // Then - the tree is sound, a row excusing a TypeScript test alone is no DIVERGENT, and each loose line is named
        expect([sound, loose]).toStrictEqual([
            [],
            [
                'specs/port/untranslated.txt: `a_test.go::TestD dropped by the vision: no place` cites no section of DECISIONS or STATE.md',
                'specs/port/divergences.md: the row `d` excuses a Go test and names no decision or plan row it follows',
                'specs/port/divergences.md: the row `f` excuses a Go test and names no decision or plan row it follows',
            ],
        ]);
    });

    test('a case the emulator drops is DROPPED debt: counted, risen by a line that cites its amendment alone', () => {
        // Given - the tree as written with a cited line, and the same with a line that cites nothing
        const cited = 'programs/id/cases/user.spec.yaml: dropped by amendment 42\n';
        const sound = tree({ 'packages/test/systems/dropped.txt': cited });
        const loose = tree({
            'packages/test/systems/dropped.txt': `${cited}programs/df/cases/root.spec.yaml: dropped by the vision\n`,
        });

        // Then - the cited line counts and passes, the other is named, and the list may rise
        expect([
            unformed(filesOf(sound)),
            unformed(filesOf(loose)),
            measure(filesOf(sound)).find((one) => one.name === 'packages/test/systems/dropped.txt')
                ?.count,
            mayRise.has('packages/test/systems/dropped.txt'),
        ]).toStrictEqual([
            [],
            [
                'packages/test/systems/dropped.txt: `programs/df/cases/root.spec.yaml: dropped by the vision` cites no amendment',
            ],
            1,
            true,
        ]);
    });

    test('a row that lets a line differ is DIVERGENT too: counted, held to its written number, and refused unless it cites what it follows', () => {
        // Given - a row of the two engines citing an amendment, and a row of the recordings citing nothing
        const lineRows = [
            '## The two engines',
            '',
            '| Line asked | The oracle | Now | Asked by | Red |',
            '| --- | --- | --- | --- | --- |',
            '| `{"call":"a.b","input":{}}` | `x` | `y` | amendment 38 | `b.test.ts` › b |',
            '',
            '## The recordings',
            '',
            '| Line asked | The recording | Now | Asked by | Red |',
            '| --- | --- | --- | --- | --- |',
            '| `{"call":"a.c","input":{}}` | `x` | `y` | a reader | `b.test.ts` › b |',
            '',
        ].join('\n');
        const files = filesOf(
            tree({ 'specs/port/divergences.md': `${divergenceRows}${lineRows}` }),
        );
        const raised = countsOf(
            written.replace('divergences.md:lines ceiling 0', 'divergences.md:lines ceiling 2'),
        ).counts;

        // Then - two rows counted, above the written zero; the rise from the base is no refusal; the uncited row is named
        expect(held(countsOf(written).counts, measure(files))).toStrictEqual([
            'specs/port/divergences.md:lines counts 2, above its ceiling of 0',
        ]);
        expect(loosened(countsOf(written).counts, raised, new Set())).toStrictEqual([]);
        expect(unformed(files)).toStrictEqual([
            'specs/port/divergences.md: the row `{"call":"a.c","input":{}}` lets a line differ and names no decision or plan row it follows',
        ]);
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
            'api 31\napi ceiling many\npackages/test/systems/pending.txt ceiling 2\npackages/test/systems/pending.txt ceiling 2\n',
        );

        // Then - each is refused with its line
        expect(read.refused).toStrictEqual([
            'ceilings.txt:1: `api 31` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:2: `api ceiling many` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:4: packages/test/systems/pending.txt is written twice',
        ]);
    });
});
