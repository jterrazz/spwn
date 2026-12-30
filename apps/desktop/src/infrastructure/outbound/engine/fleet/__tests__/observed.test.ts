import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const at = '2026-12-01T10:00:00Z';
const observed = '2026-12-01T09:00:00Z';

function checks() {
    // Given - the health list, each run and the observations have independent timestamps
    const displayed = 'domekitchen-linux';
    const { fleet, engine } = told();
    const reads = heard(fleet.health);
    engine
        .of('checks.list')
        .at(-1)
        ?.tell(
            line({
                answer: {
                    at,
                    machines: [
                        {
                            machine: displayed,
                            device: 'Mac',
                            machinefile: 'dev',
                            at: observed,
                            observed: { a: observed },
                            rows: [
                                { item: 'a', state: 'needs a look' },
                                { item: 'b', state: 'unknown' },
                            ],
                        },
                        {
                            machine: 'This Mac',
                            device: 'Mac',
                            machinefile: 'mac',
                            observed: {},
                            rows: [],
                        },
                    ],
                },
            }),
        );
    const read = last(reads);
    const rows = servedOf(valueOf(read));

    // Then - the list keeps its date and each check retains its own state and time
    expect(read?.kind === 'read' ? read.at : undefined).toBe(Date.parse(at));
    expect(rows?.map((row) => [row.machine, row.at])).toStrictEqual([
        [displayed, Date.parse(observed)],
        ['This Mac', undefined],
    ]);
    expect(rows?.[0]?.checks.map((row) => [row.id, row.state, row.at])).toStrictEqual([
        ['a', 'fail', Date.parse(observed)],
        ['b', 'unread', 0],
    ]);
}

function rules() {
    // Given - a listing pairs each rule with its id and current state
    const { fleet, engine } = told();
    const reads = heard(fleet.rules);
    engine.of('rules.list')[0]?.tell(
        line({
            answer: {
                upkeep: '05:00',
                rules: [
                    {
                        id: 'disk',
                        sentence: 'Block low disk.',
                        kind: 'blocks',
                        on: true,
                        last: { at, machines: 3, retried: 1, failed: 2 },
                    },
                ],
            },
        }),
    );
    const listed = servedOf(valueOf(last(reads)));
    if (listed === undefined) {
        throw new Error('Missing rules');
    }

    // Then - the switch and its explanation refer to the same listed rule
    expect(listed.rules[0]?.last).toStrictEqual({
        at: Date.parse(at),
        count: 3,
        retried: 1,
        failed: 2,
    });
    const act = actOf(
        { name: 'rules.disable', inputs: { rule: '1' } },
        { devices: [], library: [], operations: [], now: 0, rules: listed },
        fleet.built,
    );
    expect([act.call.inputs, act.body, act.command]).toStrictEqual([
        { rule: 'disk' },
        'Block low disk.',
        { line: 'spwn-next rules disable disk --yes' },
    ]);
}

describe('observed', () => {
    test('keeps the listing date apart from the run and its observations', checks);

    test('binds a switch and its sentence to the id in that listing', rules);
});
