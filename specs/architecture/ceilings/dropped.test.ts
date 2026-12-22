import { filesOf } from '../../__setup__/files.ts';
import { runsOf } from '../../__setup__/told.ts';
import { measure } from '../__setup__/ceilings.ts';
import { mayRise, storiesDropped, unformed } from '../__setup__/debts.ts';
import { tree } from './__setup__/tree.ts';

const dropped = 'specs/port/stories-dropped.txt';
const story = 'app/cli/specs/stories/agents/list.spec.yaml';

describe('dropped', () => {
    test('a story file the port drops is DROPPED debt: counted, risen by a line that cites its section alone, and its runs stand for no pending line', () => {
        // Given - the tree as written with a cited story file dropped, and the same with a line that cites nothing; then the stories of the command line with that file and another
        const cited = `${story} dropped by DECISIONS "beta 1.0 is the Machine domain alone": a story of a dropped family\n`;
        const sound = filesOf(tree({ [dropped]: cited }));
        const loose = filesOf(
            tree({
                [dropped]: `${cited}app/cli/specs/stories/teams/list.spec.yaml dropped by the vision\n`,
            }),
        );
        const stories = filesOf({
            [story]: 'runs:\n    - command: agents list\n',
            'app/cli/specs/stories/machines/list.spec.yaml':
                'runs:\n    - command: machines list\n',
        });
        const left = storiesDropped(sound);
        const runs = runsOf(stories, 'app/cli/specs/stories', left);

        // Then - the cited line counts and passes, the other is named, the list may rise, and the dropped file runs nothing
        expect([
            unformed(sound),
            unformed(loose),
            measure(sound).find((one) => one.name === dropped)?.count,
            mayRise.has(dropped),
            runs.map((run) => run.command),
        ]).toStrictEqual([
            [],
            [
                `${dropped}: \`app/cli/specs/stories/teams/list.spec.yaml dropped by the vision\` cites no section of DECISIONS or STATE.md`,
            ],
            1,
            true,
            ['machines list'],
        ]);
    });
});
