import { recording, recordTarget } from '@spwn/core/kernel/confirmation/context';

import { clocked, context, refusedAct } from '../__setup__/acts.ts';

async function first(): Promise<void> {
    const { journal, shelf } = clocked();
    await journal.keep(context, 'machine.start', undefined);
    const act = recording(context);
    recordTarget(act, 'dev');
    recordTarget(act, 'nested');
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
    test('actors and elapsed time survive a restart beside a line from before', first);
});
