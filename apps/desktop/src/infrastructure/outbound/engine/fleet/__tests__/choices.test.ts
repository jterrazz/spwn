import { describe, expect, test } from 'vitest';

import { actOf } from '../../../../../application/fleet/acts.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { reviewed } from '../../../../../application/fleet/reviewed.ts';
import { heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

const at = '2026-12-01T10:00:00Z';
const observed = '2026-12-01T09:00:00Z';
const digest = '0123456789abcdef';

function checks() {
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

async function levels() {
    const displayed = 'domekitchen-linux';
    const { fleet, engine } = told();
    if (fleet.choices === undefined) {
        throw new Error('Missing levels');
    }
    const reads = heard(fleet.choices);
    const row = { machine: displayed, from: 'none', unknown: true, pending: true };
    engine.of('settings.levels')[0]?.tell(
        line({
            answer: {
                settings: [
                    {
                        name: 'timezone',
                        machines: [row],
                        devices: [{ device: 'This Mac', with: 'UTC' }],
                    },
                ],
            },
        }),
    );
    expect(valueOf(last(reads))).toStrictEqual([
        { name: 'timezone', machines: [row], shared: 'UTC' },
    ]);
    const inputs = { for: 'This Mac', with: 'machines', name: 'timezone' };
    const run = fleet.run({ name: 'settings.unset', inputs }, { kind: 'yes' });
    const first = engine.of('settings.unset')[0];
    const subject = `Also possibly affected: dev. Confirm with --seen ${digest} --yes.`;
    first?.tell(line({ failure: { code: 'confirmation.needed', when: 'Confirm', subject } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'Also possibly affected: dev.',
        seen: digest,
    });
    const retried = fleet.run(
        { name: 'settings.unset', inputs: { ...inputs, seen: digest } },
        { kind: 'yes' },
    );
    const next = engine.of('settings.unset')[1];
    expect([next?.input, next?.word]).toStrictEqual([
        { name: 'timezone', 'with-machines': 'true', seen: digest },
        { confirmed: true, target: 'This Mac' },
    ]);
    next?.tell(
        line({
            failure: {
                code: 'confirmation.needed',
                when: 'Confirm',
                subject: subject.replace(digest, 'aaaaaaaaaaaaaaaa'),
            },
        }),
    );
    await expect(retried).resolves.toMatchObject({ kind: 'refused', seen: 'aaaaaaaaaaaaaaaa' });
}

const machine = 'm1';
async function picks() {
    const { fleet, engine } = told();
    const only = 'b,a';
    const reading = fleet.preview?.(machine, only, false);
    const plan = engine.of('machinefile.plan')[0];
    expect([plan?.input, plan?.word]).toStrictEqual([{ machine, only }, {}]);
    plan?.tell(
        line({
            answer: {
                steps: [
                    { key: 'a', does: 'one' },
                    { key: 'a', does: 'two' },
                    { key: 'b', does: 'three' },
                ],
                digest,
            },
        }),
    );
    await expect(reading).resolves.toStrictEqual({
        steps: ['one', 'two', 'three'],
        keys: ['a', 'b'],
        digest,
        holds: { file: undefined, parts: [{ says: 'one' }, { says: 'two' }, { says: 'three' }] },
    });
}
async function removing() {
    const { fleet, engine } = told();
    const only = 'b,a';
    const removal = fleet.preview?.(machine, only, true);
    const preview = engine.of('machinefile.apply')[0];
    expect([preview?.input, preview?.word]).toStrictEqual([{ machine, only, remove: 'true' }, {}]);
    const subject = `2-${digest}, the plan of file on dev: remove a`;
    preview?.tell(line({ failure: { code: 'machinefile.unseen', when: 'Review', subject } }));
    await expect(removal).resolves.toStrictEqual({ digest: `2-${digest}`, steps: [subject] });
    const run = fleet.run(
        {
            name: 'machinefile.apply',
            inputs: { machines: [machine], only, seen: [`2-${digest}`], remove: 'true' },
        },
        { kind: 'typed', name: machine },
    );
    const apply = engine.of('machinefile.apply')[1];
    expect([apply?.input, apply?.word]).toStrictEqual([
        { only, seen: `2-${digest}`, remove: 'true' },
        { target: machine, typed: machine },
    ]);
    apply?.tell(line({ answer: {} }));
    await expect(run).resolves.toMatchObject({ kind: 'done' });
}

async function offline() {
    const { fleet, engine } = told();
    engine
        .of('devices.list')[0]
        ?.tell(line({ answer: { devices: [], linked: [{ name: 'mini' }] } }));
    const reached = fleet.run(
        { name: 'devices.reach', inputs: { device: 'mini' } },
        { kind: 'yes' },
    );
    engine.of('devices.reach')[0]?.tell(line({ answer: { answers: false, says: 'Offline' } }));
    await expect(reached).resolves.toStrictEqual({
        kind: 'refused',
        said: 'Offline',
        unanswered: true,
    });
}

function upkeep() {
    const { fleet, engine } = told();
    if (fleet.upkeep === undefined) {
        throw new Error('Missing upkeep');
    }
    const reads = heard(fleet.upkeep);
    engine.of('upkeep.show')[0]?.tell(line({ answer: { at: '05:15' } }));
    expect(valueOf(last(reads))).toBe('05:15');
}

async function batch() {
    const { fleet } = told();
    const view = { devices: [], library: [], operations: [], now: 0 };
    const call = { name: 'machinefile.apply', inputs: { machines: ['empty', machine] } };
    const act = await reviewed(call, view, {
        ...fleet,
        preview: async (name) => ({ steps: name === machine ? ['install'] : [], digest }),
    });
    expect(act?.call.inputs).toStrictEqual({ machines: [machine], seen: [digest] });
    await expect(
        reviewed(call, view, { ...fleet, preview: async () => ({ steps: [], digest }) }),
    ).resolves.toBeUndefined();
}

async function whole() {
    const { fleet, engine } = told();
    const preview = fleet.preview?.(machine, undefined, true);
    const request = engine.of('machinefile.apply')[0];
    expect([request?.input, request?.word]).toStrictEqual([{ machine, remove: 'true' }, {}]);
    const subject = `${digest}, the plan of file on ${machine}: old, taken back: remove old (rm old)`;
    request?.tell(line({ failure: { code: 'machinefile.unseen', when: 'Review', subject } }));
    await expect(preview).resolves.toStrictEqual({ digest, steps: [subject] });
    const result = fleet.run(
        {
            name: 'machinefile.apply',
            inputs: { machines: [machine], remove: 'true', seen: [digest] },
        },
        { kind: 'typed', name: machine },
    );
    const apply = engine.of('machinefile.apply')[1];
    expect([apply?.input, apply?.word]).toStrictEqual([
        { remove: 'true', seen: digest },
        { target: machine, typed: machine },
    ]);
    apply?.tell(line({ answer: {} }));
    await expect(result).resolves.toMatchObject({ kind: 'done' });
}

async function empty() {
    const { fleet, engine } = told();
    const preview = fleet.preview?.(machine, undefined, true);
    const subject = `${digest}, the plan of file on ${machine}: nothing to do`;
    engine
        .of('machinefile.apply')[0]
        ?.tell(line({ failure: { code: 'machinefile.unseen', when: 'Review', subject } }));
    await expect(preview).resolves.toStrictEqual({ digest, steps: [] });
}

describe('choices', () => {
    test.each([false, '  '])(
        'a malformed caveat %j cannot become an unguarded switch',
        (caveat) => {
            // Given - an otherwise readable automatic rule
            const { fleet, engine } = told();
            const reads = heard(fleet.rules);
            const rule = {
                id: 'images',
                kind: 'acts',
                on: false,
                sentence: 'Free images.',
                caveat,
            };

            // When - the engine gives a damaged warning
            engine.of('rules.list')[0]?.tell(line({ answer: { upkeep: '03:00', rules: [rule] } }));

            // Then - the window refuses to offer the switch without it
            expect(last(reads)?.kind).toBe('unread');
        },
    );

    test.each([
        ['security', false, 'spwn-next rules enable security', {}],
        ['images', true, 'spwn-next rules disable images --yes', { confirmed: true }],
    ] as const)(
        'switching %s keeps its ordinary question and word',
        async (id, on, command, word) => {
            // Given - a regular enable or a disable of a rule that carries a caveat
            const { fleet, engine } = told();
            const reads = heard(fleet.rules);
            const sentence = 'As the engine puts it.';
            const row = {
                id,
                kind: 'acts',
                on,
                sentence,
                ...(on ? { caveat: 'Only when enabling.' } : {}),
            };
            engine.of('rules.list')[0]?.tell(line({ answer: { upkeep: '03:00', rules: [row] } }));
            const rulesRead = servedOf(valueOf(last(reads)));
            if (rulesRead === undefined) {
                throw new Error('Missing rules');
            }

            // When - the switch is confirmed
            const name = on ? 'rules.disable' : 'rules.enable';
            const act = actOf(
                { name, inputs: { rule: '1' } },
                { devices: [], library: [], operations: [], now: 0, rules: rulesRead },
                fleet.built,
            );
            const result = fleet.run(act.call, { kind: 'yes' });
            const request = engine.of(name)[0];
            request?.tell(line({ answer: {} }));

            // Then - neither shows an enable warning and only disabling sends the yes
            await expect(result).resolves.toMatchObject({ kind: 'done' });
            expect([
                act.body,
                act.danger,
                act.command,
                request?.input,
                request?.word,
            ]).toStrictEqual([sentence, false, { line: command }, { rule: id }, word]);
        },
    );

    test('a whole cleanup has no filter in either request', whole);

    test('a plan with nothing to do offers nothing to approve', empty);

    test('reads the default hour', upkeep);

    test('binds the digest only to machines with work', batch);

    test('keeps the listing date apart from the run and its observations', checks);

    test('binds a switch and its sentence to the id in that listing', rules);

    test('keeps unknown rows and asks again for a changed removal', levels);

    test('previews ordered keys and deduplicates whole groups', picks);

    test('previews removals without a word and applies only with the machine typed', removing);

    test('an oversized removal gives the window repair advice and no plan to approve', async () => {
        // Given - a refused preview with separate advice and no digest
        const { fleet, engine } = told();
        const preview = fleet.preview?.(machine, undefined, true);
        const failure = {
            code: 'machinefile.preview-too-large',
            type: 'refused',
            when: 'the removal preview is too long to show in full, so nothing ran',
            repair: 'narrow the work with --only or reduce the changes, then request a new preview',
        };
        engine.of('machinefile.apply')[0]?.tell(line({ failure }));
        // Then - the window names the control that narrows the preview
        await expect(preview).rejects.toThrow(
            'The removal preview is too long to show in full, so nothing ran. Narrow the work with Keep or reduce the changes, then request a new preview.',
        );
    });

    test('reports an offline route in its own words', offline);

    test('a subject cut short cannot authorize a removal', async () => {
        // Given - the last change is cut off
        const { fleet, engine } = told();
        const preview = fleet.preview?.(machine, undefined, true);
        const subject = `${digest}, the plan on dev: remove a…`;
        engine
            .of('machinefile.apply')[0]
            ?.tell(line({ failure: { code: 'machinefile.unseen', when: 'Review', subject } }));

        // Then - a fresh preview is required
        await expect(preview).rejects.toThrow(/Review|plan|preview/iu);
    });
});
