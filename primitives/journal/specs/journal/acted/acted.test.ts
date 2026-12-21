import { recording, recordTarget } from '@spwn/core/kernel/confirmation/context';

import { clocked, context, refusedAct } from '../__setup__/acts.ts';

async function first(): Promise<void> {
    const { journal, shelf } = clocked();
    await journal.keep(context, 'machine.start', undefined);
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

    test('actors and elapsed time survive a restart beside a line from before', first);
});
