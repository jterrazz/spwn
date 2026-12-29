import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { PlanSources } from './access.ts';
import { carries } from './giving.ts';
import type { Chosen } from './plan.ts';
import { read } from './reading.ts';
import type { Policies } from './resolving.ts';

// value: what the other key of the file plans beside this one: the plugins it lists before this key's plugins, and
// those it lists after them.
export type Beside = () => Promise<{
    readonly before: readonly string[];
    readonly after: readonly string[];
}>;

// invariant: a skill or an MCP server is held over the file's whole union in its carry order, the plugins under
// `plugins:` and what they require first, then the plugins of the packs, each once, so both keys of the file decide
// the same holder and see the same plugins of the plan; the other key's plugins are read only when a plugin of this
// plan gives a skill or a server, and a plan of no file is its own union.
export async function wholeOf(
    context: Context,
    handed: PlanSources,
    machine: Machine,
    given: {
        readonly chosen: readonly Chosen[];
        readonly beside?: Beside | undefined;
        readonly policies?: Policies | undefined;
    },
): Promise<readonly Chosen[]> {
    const { chosen } = given;
    if (given.beside === undefined || !chosen.some((one) => carries(one.manifest))) {
        return chosen;
    }
    const { after, before } = await given.beside();
    const of = async (wanted: readonly string[]): Promise<readonly Chosen[]> =>
        wanted.length === 0
            ? []
            : await read(context, handed, machine, {
                  policies: given.policies,
                  requiring: true,
                  wanted,
              });
    const all = [...(await of(before)), ...chosen, ...(await of(after))];
    return all.filter((one, at) => all.findIndex((other) => other.name === one.name) === at);
}
