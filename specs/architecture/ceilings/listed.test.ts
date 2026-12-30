import { resolve } from 'node:path';

import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { gone, unlisted } from '../__setup__/unselected.ts';

const root = resolve(import.meta.dir, '../../..');
const passing = 'specs/stories/passing.txt';
const listed = 'apps/cli/specs/stories/bare/one.spec.yaml';
const closed = 'packages/extensions/machines/ports/specs/stories/closed.spec.yaml';
const fixture = 'packages/extensions/machines/ports/specs/stories/__fixtures__/open/old.spec.yaml';
const forgotten = 'packages/extensions/machines/ports/specs/stories/plans.spec.yaml';
const nested = 'apps/cli/specs/stories/machines/deep/new.spec.yaml';

function story(command: string, stdout: string): string {
    return `runs:\n    - command: ${command}\n      exit: 0\n      stdout: ${stdout}\n`;
}

// value: a tree whose stories are each counted: one passing, one that passes and only says Spwn is not open, and a
// file of a fixture.
const counted = {
    'packages/extensions/machines/ports/extension.yaml': 'extension: ports\n',
    [closed]: story('ports list', 'Spwn is not open.'),
    [fixture]: story('ports list', 'none'),
    [listed]: story('status', 'open'),
    [passing]: `${listed}\n${closed}\n`,
};

describe('listed', () => {
    test('every story of the tree is listed as passing', () => {
        // Given - the story files this tree holds, read from the disk
        const found = unlisted(filesOnDisk(root));

        // Then - none stands outside the list
        expect(found).toStrictEqual([]);
    });

    test('a story the list lacks is red by its file and what to do, wherever it stands', () => {
        // Given - a tree with every story counted, then the same with a story of an extension and one of the command line added
        const sound = unlisted(filesOf(counted));
        const grown = unlisted(
            filesOf({
                ...counted,
                [forgotten]: story('ports list --plan', 'steps'),
                [nested]: story('machines list', 'none'),
            }),
        );

        // Then - the counted tree is green, and each added story is named with the list and the floor to change
        expect(sound).toStrictEqual([]);
        expect(grown).toStrictEqual(
            [nested, forgotten].map(
                (file) =>
                    `${file} is not in ${passing}, so no run tells it: run it alone on Linux as docs/guides/test.md says, repair what is red, add its path to ${passing} and raise the floor of that list in specs/architecture/ceilings.txt`,
            ),
        );
    });

    test('every story listed is in the tree', () => {
        // Given - the list and the story files this tree holds, read from the disk
        const found = gone(filesOnDisk(root));

        // Then - no line names a story that is gone
        expect(found).toStrictEqual([]);
    });

    test('a listed story deleted is red by its line', () => {
        // Given - a tree with every line kept, then the same with the passing story deleted
        const { [listed]: _passing, ...deleted } = counted;
        const sound = gone(filesOf(counted));
        const lost = gone(filesOf(deleted));

        // Then - the kept tree is green, and the deleted story is named with the list that holds it
        expect(sound).toStrictEqual([]);
        expect(lost).toStrictEqual([
            `${passing} lists ${listed}, which is not in the tree: put the story back, or take the line away and say what it proved`,
        ]);
    });

    test('a story whose every run says Spwn is not open is red too, and a file of a fixture is no story', () => {
        // Given - the counted tree with its closed story taken off the list, and its fixture file never on it
        const loose = unlisted(filesOf({ ...counted, [passing]: `${listed}\n` }));

        // Then - the closed story alone is named
        expect(loose.map((line) => line.split(' ')[0])).toStrictEqual([closed]);
    });
});
