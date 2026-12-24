import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { pasted } from '../../../../kernel/step/pasted.ts';
import type { Needing } from './gateway/checks.ts';

// value: what a fix writes for the names of a plugin and of every plugin of the machine that needs it.
const taking = /<(?<plugin>@[\w-]+\/[\w-]+) and what needs it>/gu;

// invariant: a command a fix shows works as it is pasted: it names the machine, and a removal names every plugin
// installed there that needs what it takes back, read from the records. With no record read, the plugin alone is named.
export async function filledFor(
    context: Context,
    machine: Machine,
    needing: Needing | undefined,
    fix: string,
): Promise<string> {
    let filled = fix.replaceAll('<machine>', () => pasted(machine.name()));
    for (const plugin of new Set([...fix.matchAll(taking)].map(([, name = '']) => name))) {
        const names = (await needing?.(context, machine, plugin).catch(() => [])) ?? [];
        filled = filled.replaceAll(`<${plugin} and what needs it>`, () =>
            (names.length === 0 ? [plugin] : names).join(' '),
        );
    }
    return filled;
}
