import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { PlanSources } from './access.ts';
import { browsing } from './browsing.ts';
import { followed } from './following.ts';
import { agentActs } from './giving.ts';
import { linked } from './linked.ts';
import { oldEnough } from './oldest.ts';
import type { Act, Chosen } from './plan.ts';
import type { Policies } from './resolving.ts';
import { wholeOf } from './whole.ts';

type Given = Parameters<typeof wholeOf>[3] & {
    readonly acts: readonly Act[];
    readonly chosen: readonly Chosen[];
    readonly policies?: Policies | undefined;
    readonly records: readonly Install[];
    readonly wanted?: readonly string[] | undefined;
};

// value: what follows the plugins' own steps, once the machine has a Node new enough for them: the coding agents', then
// what each tool needs beside its package to answer by its name, the links of the commands their managers hold, and
// what is said of a tool that drives a browser where none is.
export async function ensued(
    context: Context,
    handed: PlanSources,
    machine: Machine,
    given: Given,
) {
    const { acts, chosen, policies, records, wanted } = given;
    const doubts = await oldEnough(context, machine, {
        acts,
        chosen,
        policies,
        records,
        wait: handed.wait,
    });
    const agented = await agentActs(context, handed, machine, {
        accounts: policies?.accounts ?? [],
        read: chosen,
        records,
        whole: await wholeOf(context, handed, machine, given),
    });
    const { acts: links, notices } = await linked(context, machine, { acts, chosen, records });
    const after = { acts, chosen, records, wait: handed.wait, wanted };
    const follows = await followed(context, machine, after);
    const stands = [...follows.notices, ...(await browsing(context, machine, after))];
    const said = doubts.map((says) => ({ plugin: '', says }));
    return {
        agented,
        stands,
        linking: {
            acts: [...follows.acts, ...links],
            notices: [...said, ...stands, ...notices],
        },
    };
}
