import { filesOf } from '../../__setup__/files.ts';
import { readiness } from './__setup__/readiness.ts';
import type { Evidence } from './__setup__/readiness.ts';

const passing = 'app/cli/specs/stories/bare/one.spec.yaml';
const dropped = 'app/cli/specs/stories/bare/two.spec.yaml';
const closed = 'app/cli/specs/stories/bare/not-open.spec.yaml';
const uncounted = 'extensions/ports/specs/stories/new.spec.yaml';

function story(command: string, stdout: string): string {
    return `runs:\n    - command: ${command}\n      exit: 0\n      stdout: ${stdout}\n`;
}

const ready: Evidence = {
    counts: [
        { count: 0, direction: 'ceiling', name: 'specs/acceptance/pending.txt' },
        { count: 1, direction: 'floor', name: 'specs/port/stories-passing.txt' },
        { count: 1, direction: 'ceiling', name: 'specs/port/stories-dropped.txt' },
    ],
    drifted: [],
    elsewhere: ['core/engine/system/specs/cell/root/root.test.ts'],
    files: filesOf({
        [closed]: story('status', 'Spwn is not open.'),
        [uncounted]: story('ports list', 'none'),
        'app/cli/messages.yaml': 'messages:\n    - id: not-open\n      says: Spwn is not open.\n',
        'specs/port/stories-dropped.txt': `${dropped} dropped by DECISIONS "one": reason\n`,
        'specs/port/stories-passing.txt': `${passing}\n`,
    }),
    ran: new Set(['core/engine/system/specs/cell/root/root.test.ts']),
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
        [
            'a story no list counts',
            { tracked: [uncounted] },
            `unselected: ${uncounted}`,
        ],
        [
            'a proof of another host no report holds',
            { ran: new Set<string>() },
            'not run: core/engine/system/specs/cell/root/root.test.ts',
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
});
