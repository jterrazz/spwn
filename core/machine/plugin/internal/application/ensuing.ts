import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { agentActs } from './giving.ts';
import { linked } from './linked.ts';
import { oldEnough } from './oldest.ts';
import type { Act } from './planning.ts';
import type { Chosen, Handed } from './reading.ts';
import type { Policies } from './resolving.ts';
import { wholeOf } from './whole.ts';

type Given = Parameters<typeof wholeOf>[3] & {
    readonly acts: readonly Act[];
    readonly chosen: readonly Chosen[];
    readonly policies?: Policies | undefined;
    readonly records: readonly Install[];
};

// value: what follows the plugins' own steps, once the machine has a Node new enough for them: the coding agents', then
// the links of the commands their managers hold.
export async function ensued(context: Context, handed: Handed, machine: Machine, given: Given) {
    const { acts, chosen, policies, records } = given;
    const doubts = await oldEnough(context, machine, { acts, chosen, policies, wait: handed.wait });
    const agented = await agentActs(context, handed, machine, {
        accounts: policies?.accounts ?? [],
        read: chosen,
        records,
        whole: await wholeOf(context, handed, machine, given),
    });
    const { acts: links, notices } = await linked(context, machine, { acts, chosen, records });
    const said = doubts.map((says) => ({ plugin: '', says }));
    return { agented, linking: { acts: links, notices: [...said, ...notices] } };
}
