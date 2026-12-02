import { held, lines, read, settled, written } from '../__setup__/stories.ts';

const root = '/work/spwn';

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

    test('the floor is written as a count and read back, and a count under it is refused', () => {
        // Given - a floor of 5 held, then runs that passed 7 and 4
        const text = written(5, 278);

        // Then - 7 raises it, 4 is refused naming both
        expect([text, held(text), settled(5, 7), settled(5, 4), settled(5, 5)]).toStrictEqual([
            'passing=5\nruns=278\n',
            5,
            undefined,
            'refused: 4 stories pass, and the floor holds 5: a floor only rises',
            undefined,
        ]);
    });

    test('a floor file that holds no count is read as no floor', () => {
        // Given - a file of prose
        const count = held('nothing\n');

        // Then - the floor is zero
        expect(count).toBe(0);
    });
});
