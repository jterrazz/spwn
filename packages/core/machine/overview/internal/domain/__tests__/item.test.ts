import type { Row } from '../../../contract/rows.ts';
import { rowOf } from '../item.ts';
import type { Standing } from '../item.ts';

const kept = { manager: 'brew', pkg: 'ripgrep', version: '14.1.0' };
const held = { have: '14.1.0', manager: 'brew', package: 'ripgrep' };
const byHand = { fix: 'Install it again', state: 'gone', why: 'its file is gone' };
const head = { item: '@spwn/ripgrep', kind: 'item' } as const;

describe('item', () => {
    const cases: readonly (readonly [
        string,
        Omit<Standing, 'plugin'>,
        Omit<Row, 'item' | 'kind'>,
    ])[] = [
        ['held as the file asks', { kept, named: true }, { ...held, state: 'present' }],
        [
            'held as the file asks, what it placed changed by hand',
            { handmade: byHand, kept, named: true },
            { ...held, handmade: byHand, state: 'present' },
        ],
        [
            'no app, and what it placed changed by hand',
            { handmade: byHand, named: true, placed: true },
            { handmade: byHand, state: 'present' },
        ],
        [
            'recorded, and taken off the machine by hand',
            { gone: true, kept, named: true },
            {
                ...held,
                fix: 'spwn-next machinefile apply',
                state: 'absent',
                why: 'Spwn installed it, and it is on the machine no longer: its record stands, and an apply brings it back',
            },
        ],
        [
            'found on the machine with no record',
            { named: true, picks: { manager: 'brew', pkg: 'ripgrep' }, seen: true },
            { state: 'present', why: 'Spwn does not know who installed it' },
        ],
        [
            'found on the machine with no record, held by another manager than the file picks',
            { moves: 'bun', named: true, picks: { manager: 'brew', pkg: 'ripgrep' }, seen: true },
            {
                fix: 'remove it, then apply: an item moves only once removed',
                manager: 'brew',
                package: 'ripgrep',
                state: 'changed',
                why: 'the file now picks bun; brew holds it, and Spwn does not know who installed it',
            },
        ],
        [
            'found on the machine with no record, held by a manager the file picks none in place of',
            { moves: '', named: true, picks: { manager: 'bun', pkg: 'ripgrep' }, seen: true },
            {
                fix: 'remove it, then apply: an item moves only once removed',
                manager: 'bun',
                package: 'ripgrep',
                state: 'changed',
                why: 'the file now picks no manager; bun holds it, and Spwn does not know who installed it',
            },
        ],
        [
            'named and not on the machine',
            { named: true, picks: { manager: 'apt', pkg: 'ripgrep' } },
            {
                fix: 'spwn-next machinefile apply',
                manager: 'apt',
                package: 'ripgrep',
                state: 'absent',
            },
        ],
        [
            'half installed',
            { begun: true, kept, named: true },
            {
                ...held,
                fix: 'spwn-next machinefile apply',
                state: 'absent',
                why: 'its install did not reach its end',
            },
        ],
        [
            'behind the newest its manager names',
            { kept, latest: '14.1.1', named: true },
            { ...held, fix: 'spwn-next machinefile update', latest: '14.1.1', state: 'outdated' },
        ],
        [
            'behind the newest its manager names, its copy no longer the one Spwn installed',
            { kept, latest: '14.1.1', left: 'the installed copy changed', named: true },
            {
                ...held,
                latest: '14.1.1',
                state: 'outdated',
                why: 'an update leaves it: the installed copy changed',
            },
        ],
        [
            'at the newest its manager names',
            { kept, latest: '14.1.0', named: true },
            { ...held, latest: '14.1.0', state: 'present' },
        ],
        [
            'kept by a manager the file no longer picks',
            { kept, moves: 'mise', named: true },
            {
                ...held,
                fix: 'remove it, then apply: an item moves only once removed',
                state: 'changed',
                why: 'the file now picks mise, and brew installed it',
            },
        ],
        [
            'installed from a plugin that changed since',
            { kept, named: true, rewritten: true },
            {
                ...held,
                fix: 'spwn-next machinefile apply',
                state: 'changed',
                why: 'its plugin changed since it was installed',
            },
        ],
        [
            'installed by Spwn and named no longer',
            { kept, named: false },
            {
                ...held,
                fix: 'spwn-next machinefile apply --remove',
                state: 'extra',
                why: 'Spwn installed it, and the file no longer names it',
            },
        ],
        [
            'not read',
            { kept, named: true, unread: 'brew did not answer' },
            { state: 'unknown', why: 'brew did not answer' },
        ],
    ];

    test.each(cases.map(([does, standing, row]) => [does, { row, standing }] as const))(
        'testAnAppIsInOneOfSixStates: %s',
        (_does, { row, standing }) => {
            // Given - what is known of one app on a machine

            // When - it is judged
            const judged = rowOf({ plugin: '@spwn/ripgrep', ...standing });

            // Then - it is one row, in one state, with what brings it back
            expect(judged).toStrictEqual({ ...head, ...row });
        },
    );

    test('a command of Spwn names the machine it is for, and a sentence that says what to do stays as it is', () => {
        // Given - an app missing, one behind, one left over, and one that moves to another manager
        const standings: readonly Omit<Standing, 'plugin'>[] = [
            { named: true },
            { kept, latest: '14.1.1', named: true },
            { kept, named: false },
            { kept, moves: 'mise', named: true },
            { moves: 'bun', named: true, seen: true },
        ];

        // When - each is judged for one machine
        const fixes = standings.map(
            (one) => rowOf({ plugin: '@spwn/ripgrep', ...one }, ' --on dev').fix,
        );

        // Then - the commands alone name it
        expect(fixes).toStrictEqual([
            'spwn-next machinefile apply --on dev',
            'spwn-next machinefile update --on dev',
            'spwn-next machinefile apply --remove --on dev',
            'remove it, then apply: an item moves only once removed',
            'remove it, then apply: an item moves only once removed',
        ]);
    });
});
