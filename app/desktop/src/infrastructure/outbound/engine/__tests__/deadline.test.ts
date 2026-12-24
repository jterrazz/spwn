import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../application/fleet/read.ts';
import { DEADLINE, PLAN_DEADLINE, request, sealed } from '../deadline.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from '../fleet/__tests__/bench.ts';
import { told } from '../fleet/__tests__/told.ts';
import { engineFleet } from '../fleet/fleet.ts';
import { actsOf } from '../watched.ts';

function buttonOf(read: Read<unknown> | undefined): () => void {
    if (read === undefined || read.kind === 'read' || read.retry === undefined) {
        throw new Error('Missing retry for a stalled read');
    }
    return read.retry;
}

const settings = line({ answer: { settings: [] } });
const activity = (busy: number) =>
    line({
        answer: { samples: [{ busy, memory: { total: 16 * 1024 ** 3, used: 4 * 1024 ** 3 } }] },
    });

const CUT = 'machinefile.plan after 30000 ms: dev had answered 12 commands, and not `apt` yet';

describe('deadline', () => {
    test.each([
        [CUT, ': dev had answered 12 commands, and not apt yet.'],
        ['images.list after 30000 ms', '.'],
        [undefined, '.'],
    ])('the engine that cuts a read at its own limit is heard: %s', (subject, tail) => {
        // Given - a read the engine cuts at 30 s, whose word takes a moment to arrive
        const { engine, fleet, timer } = told();
        const reads = heard(fleet.images);
        timer.pass(30_500);
        const when = 'the engine did not finish the read in time';
        engine
            .of('images.list')[0]
            ?.tell(line({ failure: { code: 'engine.read-timeout', subject, when } }));

        // Then - its sentence, never the window's own
        expect(last(reads)).toMatchObject({
            kind: 'unread',
            said: `The engine did not finish the read in time${tail}`,
        });
    });

    test.each([
        ['machinefile.plan', 'dev', PLAN_DEADLINE],
        ['machinefile.list', 'dev', PLAN_DEADLINE],
        ['machinefile.plan', 'This Mac', DEADLINE],
    ])('a silent %s of %s is unread after %i ms, and not before', (call, machine, deadline) => {
        // Given - a plan nobody answers
        const engine = holding();
        const timer = clock();
        const said: string[] = [];
        request(
            { timer, transport: sealed(engine.transport) },
            { call, input: { machine } },
            () => undefined,
            {
                expired: (why) => {
                    said.push(why);
                },
            },
        );

        // When - its time all but passes, then passes
        timer.pass(deadline - 1);
        const early = [...said];
        timer.pass(1);

        // Then - it is unread at its own deadline
        expect([early, said]).toStrictEqual([[], ['No response.']]);
    });

    test('an engine read timeout and the local deadline offer the same single retry', () => {
        // Given - the engine expires the request just before the window would
        const { engine, fleet, timer } = told();
        const cpu = heard(fleet.usage('m1', 'cpu', '1h'));
        const polls = () => engine.of('activity.show');
        timer.pass(29_999);
        const press = buttonOf(last(cpu));
        polls()[0]?.tell(
            line({
                failure: {
                    code: 'engine.read-timeout',
                    type: 'failed',
                    when: 'the engine did not finish the read in time',
                    repair: 'try the read again and check the engine log if it keeps timing out',
                },
            }),
        );
        timer.pass(1);
        const expired = last(cpu);
        // Then - one offer survives, the same press cannot replace a fresh read
        expect(expired).toMatchObject({
            kind: 'unread',
            said: 'The engine did not finish the read in time.',
        });
        expect(buttonOf(expired)).toBe(press);
        press();
        press();
        polls()[1]?.tell(activity(93));
        timer.pass(59_999);
        expect(polls()).toHaveLength(2);
        expect(valueOf(last(cpu))).toMatchObject({ bars: [93] });
    });

    test('a silent operations list can be retried without timing out a quiet stream', () => {
        // Given - the list times out before a stream opens
        const engine = holding();
        const timer = clock();
        const fleet = engineFleet({ timer, transport: engine.transport });
        const reads = heard(fleet.operations);
        timer.pass(32_000);
        expect(engine.of('operations.list')[0]?.hung()).toBe(true);
        buttonOf(last(reads))();
        engine.of('operations.list')[1]?.tell(line({ answer: { operations: [] } }));
        timer.pass(60_000);
        // Then - the live stream stays subscribed without requiring a change
        expect(engine.of('operations.watch')).toHaveLength(1);
        expect(engine.of('operations.watch')[0]?.hung()).toBe(false);
        expect(valueOf(last(reads))).toStrictEqual([]);
    });

    test('disposal retires a slow poll, its retry button and its next timer', () => {
        // Given - the last subscriber leaves a slow chart
        const { fleet, engine, timer } = told();
        const reads: Read<unknown>[] = [];
        const stop = fleet.usage(
            'm1',
            'cpu',
            '1h',
        )((read) => {
            reads.push(read);
        });
        timer.pass(4000);
        const again = buttonOf(last(reads));
        stop();
        again();
        engine.of('activity.show')[0]?.tell(activity(98));
        timer.pass(180_000);
        // Then - no late delivery or fresh request
        expect(engine.of('activity.show')).toHaveLength(1);
        expect(engine.of('activity.show')[0]?.hung()).toBe(true);
        expect(reads.map((one) => one.kind)).toStrictEqual(['waiting', 'waiting']);
    });

    test('a settings change starts a fresh deadline and retry repeats only the read', async () => {
        // Given - the settings loaded and the engine answered an action
        const engine = holding();
        const timer = clock();
        const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport });
        if (fleet.choices === undefined) {
            throw new Error('Missing settings');
        }
        const reads = heard(fleet.choices);
        const requests = () => engine.of('settings.levels');
        requests()[0]?.tell(settings);
        timer.pass(45_000);
        const first = valueOf(last(reads));
        const inputs = { for: 'This Mac', with: 'machines', name: 'timezone' };
        const ran = fleet.run({ name: 'settings.unset', inputs }, { kind: 'yes' });
        engine.of('settings.unset')[0]?.tell(line({ answer: {} }));
        await ran;
        const stalled = requests()[1];
        timer.pass(3999);
        const early = last(reads);
        timer.pass(1);

        // Then - a fresh retry, a closed request at the deadline, no second mutation or late answer
        expect([first, early, last(reads)?.kind, typeof buttonOf(last(reads))]).toStrictEqual([
            [],
            { kind: 'waiting' },
            'waiting',
            'function',
        ]);
        timer.pass(28_000);
        expect(stalled?.hung()).toBe(true);
        expect(last(reads)).toMatchObject({ kind: 'unread', said: 'No response.' });
        buttonOf(last(reads))();
        requests()[2]?.tell(settings);
        stalled?.tell(line({ answer: {} }));
        timer.pass(60_000);
        expect(valueOf(last(reads))).toStrictEqual([]);
        expect(engine.asked.map((one) => one.call)).toStrictEqual([
            'settings.levels',
            'settings.unset',
            'settings.levels',
            'settings.levels',
        ]);
    });

    test('a late page can retry a silent watch with the shell still listening', () => {
        // Given - one shared wait, already slow when the page arrives
        const engine = holding();
        const timer = clock();
        const fleet = engineFleet({ timer, transport: engine.transport });
        const shell = heard(fleet.devices);
        timer.pass(4000);
        const page = heard(fleet.devices);
        const watches = () => engine.of('machines.watch');

        // Then - one fresh watch for both listeners, immune to duplicate clicks and old replies
        expect(watches()).toHaveLength(1);
        const again = buttonOf(last(page));
        again();
        again();
        expect(watches().map((one) => one.hung())).toStrictEqual([true, false]);
        watches()[1]?.tell(line({ each: FLEET }));
        watches()[0]?.tell(line({ each: { machines: [] } }));
        timer.pass(60_000);
        expect(valueOf(last(shell))[0]?.name).toBe('Mac mini');
        expect(last(page)).toStrictEqual(last(shell));
        expect(watches()[1]?.hung()).toBe(false);
    });

    test('one retry replaces a silent first activity read for every chart in that span', () => {
        // Given - two charts and a different span with independent work
        const { fleet, engine, timer } = told();
        const cpu = heard(fleet.usage('m1', 'cpu', '1h'));
        const memory = heard(fleet.usage('m1', 'memory', '1h'));
        heard(fleet.usage('m1', 'cpu', '6m'));
        const polls = () => engine.of('activity.show');
        timer.pass(4000);

        // Then - both charts share the retry, the other span is left alone
        const again = buttonOf(last(cpu));
        expect(buttonOf(last(memory))).toBe(again);
        again();
        expect(polls().map((one) => one.hung())).toStrictEqual([true, false, false]);
        polls()[2]?.tell(activity(70));
        polls()[0]?.tell(activity(182));
        timer.pass(32_000);
        expect(valueOf(last(cpu))).toMatchObject({ bars: [70] });
        expect(valueOf(last(memory))).toMatchObject({ bars: [4] });
        expect(polls()[1]?.hung()).toBe(true);
    });

    test('a silent later poll retires the old sample and resumes on its own', () => {
        // Given - fresh figures and a second poll with no answer
        const { fleet, engine, timer } = told();
        const cpu = heard(fleet.usage('m1', 'cpu', '1h'));
        const memory = heard(fleet.usage('m1', 'memory', '1h'));
        const polls = () => engine.of('activity.show');
        polls()[0]?.tell(activity(182));
        timer.pass(60_000);
        const count = polls().length;

        // Then - neither metric stays current, even for a later subscriber
        expect([count, last(cpu)?.kind]).toStrictEqual([2, 'waiting']);
        timer.pass(4000);
        expect(buttonOf(last(cpu))).toBe(buttonOf(last(memory)));
        timer.pass(28_000);
        const hung = polls()[1]?.hung();
        const late = heard(fleet.usage('m1', 'cpu', '1h'));
        expect([hung, last(late)?.kind, buttonOf(last(late))]).toStrictEqual([
            true,
            'unread',
            buttonOf(last(cpu)),
        ]);
        timer.pass(60_000);
        const resumed = polls().length;
        polls()[2]?.tell(activity(65));
        polls()[1]?.tell(activity(185));
        expect([resumed, valueOf(last(late))]).toMatchObject([3, { bars: [65] }]);
        expect(last(late)).toStrictEqual(last(cpu));
    });
});
