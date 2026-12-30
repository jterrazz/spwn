import { recording, recordPart, recordTarget } from '@spwn/core/kernel/confirmation/context';

import { clocked, context, refusedAct } from '../../../__tests__/journal/acts.ts';

async function first(): Promise<void> {
    // Given - a journal with one entry from before actor and timing information was recorded
    const { journal, shelf } = clocked();
    await journal.keep(context, 'machine.start', undefined);

    // When - record a user action, a refused repair and scheduled cleanup, then reopen the journal
    const act = recording(context, 'machine.start');
    recordTarget(act, 'machine.stop', 'nested');
    recordTarget(act, 'machine.start', 'dev');
    recordTarget(act, 'machine.stop', 'nested');
    await journal.keep(act, 'machine.start', undefined, { actor: 'you', took: 0 });
    await journal.keep(context, 'needs.fix', refusedAct.of('private'), {
        actor: 'need-fix',
        took: 5,
    });
    await journal.keep(context, 'machines.cleanup', undefined, {
        actor: 'upkeep',
        rule: 'old-benches',
        took: 70,
    });
    const read = clocked(shelf).journal.calls.find((one) => one.meta().name === 'journal.show');
    const before = { at: '2026-11-30T12:00:00Z', call: 'machine.start', outcome: 'done' };
    const result1 = await read?.invoke(context, '{}');

    // Then - the old line and the new targets, actors and durations survive a restart
    expect(result1).toStrictEqual({
        damaged: [],
        lines: [
            before,
            { ...before, actor: 'you', took: 0, target: 'dev' },
            {
                ...before,
                call: 'needs.fix',
                actor: 'need-fix',
                took: 5,
                outcome: 'refused',
                failure: refusedAct.code,
                sentence: refusedAct.when,
            },
            { ...before, call: 'machines.cleanup', actor: 'upkeep', rule: 'old-benches', took: 70 },
        ],
    });
}

describe('acted', () => {
    test('conflicting machine names leave the act without a target', async () => {
        // Given - the same act reports two distinct targets, then repeats the first
        const { journal } = clocked();
        const act = recording(context, 'machines.cleanup');
        for (const name of ['Alpha', 'Beta', 'Alpha']) {
            recordTarget(act, 'machines.cleanup', name);
        }
        await journal.keep(act, 'machines.cleanup', undefined);

        // Then - no guest is picked to represent the group
        const read = journal.calls.find((one) => one.meta().name === 'journal.show');
        const answer = await read?.invoke(context, '{}');
        expect(answer).toStrictEqual({
            damaged: [],
            lines: [{ at: '2026-11-30T12:00:00Z', call: 'machines.cleanup', outcome: 'done' }],
        });
    });

    test('an act says how much of its call it did, never what a call within it did, nor a text too long to print', async () => {
        // Given - an apply of one app, one a nested call speaks in, and one of too many names
        const { journal } = clocked();
        const call = 'machinefile.apply';
        for (const [by, part] of [
            [call, '@spwn/jq'],
            ['plugins.install', '@spwn/jq'],
            [call, 'x'.repeat(129)],
        ] as const) {
            const act = recording(context, call);
            recordPart(act, by, part);
            await journal.keep(act, call, undefined);
        }

        // Then - the first alone carries its part
        const read = journal.calls.find((one) => one.meta().name === 'journal.show');
        const answer = await read?.invoke(context, '{}');
        const line = { at: '2026-11-30T12:00:00Z', call, outcome: 'done' };
        expect(answer).toStrictEqual({
            damaged: [],
            lines: [{ ...line, part: '@spwn/jq' }, line, line],
        });
    });

    test('actors and elapsed time survive a restart beside a line from before', first);
});
