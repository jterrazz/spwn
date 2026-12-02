import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { filesOf, filesOnDisk } from '../__setup__/files.ts';
import { ceilingsFile, countsOf, held, loosened, measure } from './__setup__/ceilings.ts';
import { tree, written } from './__setup__/tree.ts';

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
        const kept = base === undefined ? [] : countsOf(base).counts;

        // Then - no ceiling rose, no floor fell, none turned or left while it counts
        expect(loosened(kept, now, counted)).toStrictEqual([]);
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
