import type { Context } from '../../../../kernel/confirmation/context.ts';
import { managersOf } from '../domain/method.ts';
import type { Library } from './gateway/gateway.ts';
import type { Policies } from './resolving.ts';

// value: a Library that reads each plugin once for the whole of one plan, what it gave kept by name.
export function readOnce(library: Library): Library {
    const kept = new Map<string, ReturnType<Library['plugin']>>();
    return {
        pack: async (context, name) => await library.pack(context, name),
        plugins: async (context, unread) => await library.plugins(context, unread),
        plugin: async (context, name) => {
            const held = kept.get(name) ?? library.plugin(context, name);
            kept.set(name, held);
            return await held;
        },
    };
}

// invariant: the managers a plan's files name are those the plugins they name bring, under either key, and every
// plugin those require, read as a whole before the first is counted, so the verdict on a manager brought never
// depends on the order of `plugins:` or on which plugin was read first; a plugin that cannot be read brings none here,
// and its own read refuses the plan.
async function managersNamed(
    context: Context,
    library: Library,
    names: readonly string[],
): Promise<readonly string[]> {
    const seen = new Set<string>();
    const managers = new Set<string>();
    const waiting = [...names];
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
        if (seen.has(next)) {
            continue;
        }
        seen.add(next);
        const [manifest] = await library.plugin(context, next).catch(() => [undefined]);
        for (const key of managersOf(manifest)) {
            managers.add(key);
        }
        waiting.push(...(manifest?.requires ?? []));
    }
    return [...managers];
}

export type Selection = {
    readonly wanted: readonly string[];
    readonly policies?: Policies | undefined;
};

// value: the managers the files of a plan name, read once, as a whole, only when a resolution first asks: from the
// plugins the plan wants and those the file names under its other key, which a key that cannot be read leaves out.
export function namedBy(
    context: Context,
    library: Library,
    asked: Selection,
): () => Promise<readonly string[]> {
    let reading: Promise<readonly string[]> | undefined;
    return async () => {
        reading ??= (async () => {
            const files =
                (await asked.policies?.files?.().catch((): readonly string[] => [])) ?? [];
            return await managersNamed(context, library, [...asked.wanted, ...files]);
        })();
        return await reading;
    };
}
