import { resolve } from 'node:path';

import { filesOf, filesOnDisk } from '../../__setup__/files.ts';
import { unlisted } from '../__setup__/unselected.ts';

const root = resolve(import.meta.dir, '../../..');
const passing = 'specs/port/stories-passing.txt';
const dropped = 'specs/port/stories-dropped.txt';
const listed = 'app/cli/specs/stories/bare/one.spec.yaml';
const left = 'app/cli/specs/stories/agents/list.spec.yaml';
const closed = 'extensions/ports/specs/stories/closed.spec.yaml';
const fixture = 'extensions/ports/specs/stories/__fixtures__/open/old.spec.yaml';
const forgotten = 'extensions/ports/specs/stories/plans.spec.yaml';
const nested = 'app/cli/specs/stories/machines/deep/new.spec.yaml';

function story(command: string, stdout: string): string {
    return `runs:\n    - command: ${command}\n      exit: 0\n      stdout: ${stdout}\n`;
}

// value: a tree whose stories are each counted: one passing, one dropped, one that passes and only says Spwn is not
// open, and a file of a fixture.
const counted = {
    [closed]: story('ports list', 'Spwn is not open.'),
    [fixture]: story('ports list', 'none'),
    [left]: story('agents list', 'none'),
    [listed]: story('status', 'open'),
    [dropped]: `${left} dropped by DECISIONS "one": reason\n`,
    [passing]: `${listed}\n${closed}\n`,
};

describe('listed', () => {
    test('every story of the tree is listed as passing, or dropped by a decision', () => {
        // Given - the story files this tree holds, read from the disk
        const found = unlisted(filesOnDisk(root));

        // Then - none stands outside both lists
        expect(found).toStrictEqual([]);
    });

    test('a story in neither list is red by its file and what to do, wherever it stands', () => {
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
                    `${file} is in neither ${passing} nor ${dropped}, so no run tells it: run it alone on Linux as docs/guides/test.md says, repair what is red, add its path to ${passing} and raise the floor of that list in specs/architecture/ceilings.txt`,
            ),
        );
    });

    test('a story whose every run says Spwn is not open is red too, and a file of a fixture is no story', () => {
        // Given - the counted tree with its closed story taken off the list, and its fixture file in no list
        const loose = unlisted(filesOf({ ...counted, [passing]: `${listed}\n` }));

        // Then - the closed story alone is named
        expect(loose.map((line) => line.split(' ')[0])).toStrictEqual([closed]);
    });
});
