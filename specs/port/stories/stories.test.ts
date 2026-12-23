import { resolve } from 'node:path';

import {
    apart,
    differs,
    droppedFiles,
    lines,
    listed,
    passingFiles,
    read,
    tells,
} from '../__setup__/stories.ts';

const root = '/work/spwn';
const repository = resolve(import.meta.dir, '../../..');

function report(): string {
    return JSON.stringify({
        testResults: [
            {
                assertionResults: [
                    { failureMessages: [], status: 'passed', title: 'a bare spwn says what it is' },
                    {
                        failureMessages: [
                            'AssertionError: expected 3 to be 0\n    at run (x.ts:1)',
                        ],
                        status: 'failed',
                        title: 'status asks the engine',
                    },
                ],
                name: `${root}/app/cli/specs/stories/bare/configuration.spec.yaml`,
                status: 'failed',
            },
            {
                assertionResults: [],
                message: 'Error: spawn bun ENOENT\n    at spawn',
                name: `${root}/extensions/notes/specs/stories/list.spec.yaml`,
                status: 'failed',
            },
            {
                assertionResults: [
                    { failureMessages: [], status: 'passed', title: 'ends when the command ends' },
                ],
                name: `${root}/app/cli/specs/stand-in/ended/ended.test.ts`,
                status: 'passed',
            },
        ],
    });
}

describe('stories', () => {
    test('a report of the runner tells each story, passed or failed with the first line of its reason, and a file that ran none', () => {
        // Given - one story passed, one failed, and one file that failed before any story ran
        const found = read(report(), root);
        if (typeof found === 'string') {
            throw new TypeError(found);
        }

        // Then - each is a line, the passing ones counted
        expect(found).toStrictEqual({
            passing: 1,
            stories: [
                {
                    file: 'app/cli/specs/stories/bare/configuration.spec.yaml',
                    reason: '',
                    title: 'a bare spwn says what it is',
                },
                {
                    file: 'app/cli/specs/stories/bare/configuration.spec.yaml',
                    reason: 'AssertionError: expected 3 to be 0',
                    title: 'status asks the engine',
                },
                {
                    file: 'extensions/notes/specs/stories/list.spec.yaml',
                    reason: 'Error: spawn bun ENOENT',
                    title: '',
                },
            ],
        });
        expect(lines(found)).toStrictEqual([
            'pass app/cli/specs/stories/bare/configuration.spec.yaml › a bare spwn says what it is',
            'fail app/cli/specs/stories/bare/configuration.spec.yaml › status asks the engine: AssertionError: expected 3 to be 0',
            'fail extensions/notes/specs/stories/list.spec.yaml: Error: spawn bun ENOENT',
        ]);
    });

    test('a report that is no JSON is refused, naming it', () => {
        // Given - the runner died before it wrote its report
        const found = read('Error: go not found', root);

        // Then - a refusal, never a count of zero
        expect(found).toBe(
            'refused: the runner wrote no report of stories, it said `Error: go not found`',
        );
    });

    test('a story file passes when each of its stories passed', () => {
        // Given - the report, and one whose two files passed
        const found = read(report(), root);
        if (typeof found === 'string') {
            throw new TypeError(found);
        }
        const passed = {
            passing: 2,
            stories: [
                { file: 'b.spec.yaml', reason: '', title: 'b' },
                { file: 'a.spec.yaml', reason: '', title: 'a' },
            ],
        };

        // Then - the file of a failed story is out, and the files that passed are sorted
        expect(passingFiles(found)).toStrictEqual([]);
        expect(passingFiles(passed)).toStrictEqual(['a.spec.yaml', 'b.spec.yaml']);
    });

    test('a story whose every run answers not-open tells nothing, and one with a run that answers other tells', () => {
        // Given - the sentence of the message, and three stories as the command line writes them
        const sentence = /Spwn is not open/u;
        const closed =
            'runs:\n  - command: status\n    exit: 3\n    stdout: ""\n    stderr: |\n      Spwn is not open\n        repair: open it: spwn-next open\n';
        const mixed = `${closed}  - command: bare\n    exit: 0\n    stdout: |\n      spwn is the command line\n`;

        // Then - the closed one tells nothing, the mixed one tells, and a story with no run tells nothing
        expect([
            tells('app/cli/specs/stories/status/not-open.spec.yaml', closed, sentence),
            tells('app/cli/specs/stories/bare/configuration.spec.yaml', mixed, sentence),
            tells('app/cli/specs/stories/none.spec.yaml', 'description: x\n', sentence),
        ]).toStrictEqual([false, true, false]);
    });

    test('the committed list is the run: a story listed that fails and a story passing that is not listed are each named', () => {
        // Given - a list of two, and a run that passes one of them and another
        const list = listed('a.spec.yaml\n\nb.spec.yaml\n');

        // Then - the one that fails and the one not listed are named, and equal ones are not
        expect(list).toStrictEqual(['a.spec.yaml', 'b.spec.yaml']);
        expect(differs(list, ['a.spec.yaml', 'c.spec.yaml'])).toStrictEqual([
            'b.spec.yaml is listed and does not pass on the TypeScript program',
            'c.spec.yaml passes on the TypeScript program and is not listed',
        ]);
        expect(differs(list, list)).toStrictEqual([]);
        expect(listed('')).toStrictEqual([]);
    });

    test('a story file dropped by a decision is told dropped, never passing nor failing, and a dropped file the run did not report is named', () => {
        // Given - the report, with its failing story file dropped by a decision, and a dropped file the run never reported
        const told = read(report(), root);
        const dropped = droppedFiles(
            [
                'app/cli/specs/stories/bare/configuration.spec.yaml dropped by DECISIONS "beta 1.0 is the Machine domain alone": a story of a dropped family',
                '',
                'app/cli/specs/stories/agents/gone.spec.yaml dropped by DECISIONS "beta 1.0 is the Machine domain alone": a file moved away',
            ].join('\n'),
        );
        const split = typeof told === 'string' ? undefined : apart(told, dropped);

        // Then - the dropped file is told apart and counts neither way, the other file is kept, and the unreported one is named
        expect(split?.told).toStrictEqual([
            'dropped app/cli/specs/stories/bare/configuration.spec.yaml',
        ]);
        expect(split === undefined ? [] : lines(split.kept)).toStrictEqual([
            'fail extensions/notes/specs/stories/list.spec.yaml: Error: spawn bun ENOENT',
        ]);
        expect(split?.kept.passing).toBe(0);
        expect(split?.stale).toStrictEqual([
            'app/cli/specs/stories/agents/gone.spec.yaml is listed dropped and the run reported no such story file',
        ]);
    });

    test('make port-stories plays the stories under Node, and starts no suite that Bun alone reads', () => {
        // Given - a member whose files are read by Vitest in several projects, `cli` being the stories
        const asked = ['make', '--no-print-directory', '-n', 'port-stories'];

        // When - make says what the target runs
        const said = Bun.spawnSync(asked, { cwd: repository }).stdout.toString();
        const runs = said.split('\n').filter((line) => line.includes('exec vitest'));

        // Then - its one run of Vitest names the project of the stories
        expect(runs).toHaveLength(1);
        expect(runs[0]).toContain('--project cli ');
    });
});
