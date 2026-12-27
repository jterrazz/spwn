import { filesOf } from '../../__setup__/files.ts';
import { runsOf } from '../../__setup__/told.ts';
import { measure } from '../__setup__/ceilings.ts';
import { mayRise, storiesParked, unformed } from '../__setup__/debts.ts';
import { tree } from './__setup__/tree.ts';

const parked = 'specs/stories/parked.txt';
const story = 'apps/cli/specs/stories/agents/list.spec.yaml';

describe('parked', () => {
    test('a story file parked for a later space is counted, risen by a line that names the space alone, and its runs stand for no pending line', () => {
        // Given - the tree as written with a story file parked, and the same with a line that names no space; then the stories of the command line with that file and another
        const named = `${story} parked for the Agent space\n`;
        const sound = filesOf(tree({ [parked]: named }));
        const loose = filesOf(
            tree({
                [parked]: `${named}apps/cli/specs/stories/teams/list.spec.yaml parked for later\n`,
            }),
        );
        const stories = filesOf({
            [story]: 'runs:\n    - command: agents list\n',
            'apps/cli/specs/stories/machines/list.spec.yaml':
                'runs:\n    - command: machines list\n',
        });
        const left = storiesParked(sound);
        const runs = runsOf(stories, 'apps/cli/specs/stories', left);

        // Then - the parked line counts and passes, the other is named, the list may rise, and the parked file runs nothing
        expect([
            unformed(sound),
            unformed(loose),
            measure(sound).find((one) => one.name === parked)?.count,
            mayRise.has(parked),
            runs.map((run) => run.command),
        ]).toStrictEqual([
            [],
            [
                `${parked}: \`apps/cli/specs/stories/teams/list.spec.yaml parked for later\` names no space it is parked for`,
            ],
            1,
            true,
            ['machines list'],
        ]);
    });
});
