import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import type { PlanSources } from './access.ts';
import type { Act, Chosen, Notice } from './plan.ts';
import { promised } from './reading.ts';

type Given = {
    readonly acts: readonly Pick<Act, 'plugin'>[];
    readonly chosen: readonly Chosen[];
    readonly records: readonly Pick<Install, 'plugin'>[];
};

// value: the commands of the plugins of a plan and of those already installed, by the name of each plugin.
async function given(
    context: Context,
    { library }: Pick<PlanSources, 'library'>,
    { chosen, records }: Given,
): Promise<ReadonlyMap<string, readonly string[]>> {
    const all = new Map(promised(chosen));
    for (const { plugin } of records.filter((one) => !all.has(one.plugin))) {
        const [manifest] = await library.plugin(context, plugin).catch(() => [undefined]);
        all.set(plugin, manifest?.provides ?? []);
    }
    return all;
}

// invariant: two plugins that give the same command are both named before either is installed: a terminal runs one of
// them, and which one is not Spwn's to choose. It refuses nothing, and a plan that installs neither says nothing.
export async function rivals(
    context: Context,
    handed: Pick<PlanSources, 'library'>,
    asked: Given,
): Promise<readonly Notice[]> {
    const coming = new Set(asked.acts.map((act) => act.plugin));
    const gives = asked.chosen.some(
        (one) => coming.has(one.name) && (one.manifest.provides ?? []).length > 0,
    );
    if (!gives) {
        return [];
    }
    const by = new Map<string, string[]>();
    for (const [plugin, commands] of await given(context, handed, asked)) {
        for (const command of new Set(commands)) {
            by.set(command, [...(by.get(command) ?? []), plugin]);
        }
    }
    return [...by]
        .filter(([, all]) => all.length > 1 && all.some((one) => coming.has(one)))
        .map(([command, all]) => ({
            plugin: all.find((one) => coming.has(one)) ?? '',
            says: `${all.join(' and ')} each give the command ${command}: a terminal runs the one it finds first. Keep one of them, or check with \`command -v ${command}\``,
        }));
}
