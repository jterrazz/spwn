import { filesOf } from '../../__setup__/files.ts';
import { casesIn, readiness } from './__setup__/readiness.ts';
import type { Evidence } from './__setup__/readiness.ts';

const passing = 'app/cli/specs/stories/bare/one.spec.yaml';
const dropped = 'app/cli/specs/stories/bare/two.spec.yaml';
const closed = 'app/cli/specs/stories/bare/not-open.spec.yaml';
const uncounted = 'extensions/ports/specs/stories/new.spec.yaml';

function story(command: string, stdout: string): string {
    return `runs:\n    - command: ${command}\n      exit: 0\n      stdout: ${stdout}\n`;
}

const cell = 'core/engine/system/specs/cell/root/root.test.ts';
const here = 'core/kernel/specs/one.test.ts';
const passed = [
    { ended: 'passed', file: cell, name: ' root' },
    { ended: 'passed', file: here, name: 'one says' },
] as const;

const ready: Evidence = {
    cases: passed,
    counts: [
        { count: 0, direction: 'ceiling', name: 'specs/acceptance/pending.txt' },
        { count: 1, direction: 'floor', name: 'specs/port/stories-passing.txt' },
        { count: 1, direction: 'ceiling', name: 'specs/port/stories-dropped.txt' },
    ],
    drifted: [],
    elsewhere: [cell],
    files: filesOf({
        [closed]: story('status', 'Spwn is not open.'),
        [uncounted]: story('ports list', 'none'),
        'app/cli/messages.yaml': 'messages:\n    - id: not-open\n      says: Spwn is not open.\n',
        'specs/port/stories-dropped.txt': `${dropped} dropped by DECISIONS "one": reason\n`,
        'specs/port/stories-passing.txt': `${passing}\n`,
    }),
    tracked: [passing, dropped, closed, 'app/cli/specs/stand-in/ended/ended.test.ts'],
};

describe('readiness', () => {
    test('a tree with nothing owed is ready, and what a decision dropped is counted apart', () => {
        // Given - empty ledgers, each story counted, the proof of another host reported, no file drifted
        const found = readiness(ready);

        // Then - no gap is left, and the drop is still said
        expect(found).toStrictEqual({
            dropped: ['dropped by a decision: specs/port/stories-dropped.txt holds 1'],
            gaps: [],
        });
    });

    test.each([
        [
            'a line of a live ledger',
            { counts: [{ count: 2, direction: 'ceiling', name: 'specs/acceptance/pending.txt' }] },
            'owed: specs/acceptance/pending.txt holds 2',
        ],
        [
            'an option only a run with Spwn closed types',
            {
                counts: [
                    {
                        beyond: ['option start --wait'],
                        count: 1,
                        direction: 'ceiling',
                        name: 'app/cli/specs/stories/pending.txt',
                    },
                ],
            },
            'closed only: option start --wait, told by no run with Spwn open',
        ],
        ['a story no list counts', { tracked: [uncounted] }, `unselected: ${uncounted}`],
        ['a proof of another host no report holds', { cases: [passed[1]] }, `not run: ${cell}`],
        [
            'a failed case, though another of its file passed',
            { cases: [...passed, { ended: 'failed', file: cell, name: ' other' }] },
            `failed: ${cell} holds 1`,
        ],
        [
            'a case every report skips',
            { cases: [...passed, { ended: 'skipped', file: here, name: 'one waits' }] },
            `skipped: ${here} holds 1`,
        ],
        [
            'a missing report of make test',
            { cases: [passed[0]] },
            'not given: the report of make test, .artifacts/reach/tests.xml, which names what it skips',
        ],
        [
            'a field a plugin declares that nothing reads',
            {
                files: filesOf({
                    'app/cli/messages.yaml':
                        'messages:\n    - id: not-open\n      says: Spwn is not open.\n',
                    'core/plugin/specs/schema/no-consumer.yaml': 'service: No relay runs.\n',
                    'specs/port/stories-dropped.txt': `${dropped} dropped by DECISIONS "one": reason\n`,
                    'specs/port/stories-passing.txt': `${passing}\n${closed}\n`,
                }),
            },
            'no effect: core/plugin/specs/schema/no-consumer.yaml holds 1',
        ],
        [
            'a generated file edited by hand',
            { drifted: ['docs/reference/commands.md'] },
            'drifted: docs/reference/commands.md is not what make generate writes',
        ],
    ] as const satisfies readonly (readonly [string, Partial<Evidence>, string])[])(
        '%s is a gap',
        (_, change, gap) => {
            // Given - the ready tree with that one thing changed
            const { gaps } = readiness({ ...ready, ...change });

            // Then - it is named, alone
            expect(gaps).toStrictEqual([gap]);
        },
    );

    test('a case skipped here and passed in the report of another host is no gap', () => {
        // Given - the same case, skipped by one report and passed by another
        const waits = { file: here, name: 'one waits' };
        const cases = [
            ...passed,
            { ended: 'skipped', ...waits } as const,
            { ended: 'passed', ...waits } as const,
        ];

        // Then - nothing is left
        expect(readiness({ ...ready, cases }).gaps).toStrictEqual([]);
    });

    test('a report says of each case whether it passed, failed or was skipped', () => {
        // Given - a report as bun test writes one
        const report = `<testsuites><testsuite name="a" file="a.test.ts">
            <testcase name="ok" classname="g" time="0" file="a.test.ts" line="2" assertions="1" />
            <testcase name="bad" classname="g" time="0" file="a.test.ts" line="3" assertions="1">
                <failure type="Error" message="a &gt; b">Error</failure>
            </testcase>
            <testcase name="waits" classname="g" time="0" file="a.test.ts" line="4" assertions="0">
                <skipped />
            </testcase></testsuite></testsuites>`;

        // Then - each is read as it ended
        expect(casesIn(report).map((one) => [one.name, one.ended])).toStrictEqual([
            ['g ok', 'passed'],
            ['g bad', 'failed'],
            ['g waits', 'skipped'],
        ]);
    });
});
