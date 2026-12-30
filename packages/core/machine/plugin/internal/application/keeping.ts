import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { InstalledIf } from '../../../../plugin/manifest.ts';
import type { Method } from '../domain/method.ts';
import { listsName, providerOf } from '../domain/providers/registry.ts';
import { seenBy } from './held.ts';
import { listing } from './listed.ts';

export type Holdings = {
    readonly machine: Machine;
    readonly globals: Map<string, Promise<readonly string[]>>;
};

// value: what was read once per plan, kept by its key.
export async function once<T>(
    kept: Map<string, Promise<T>>,
    key: string,
    read: () => Promise<T>,
): Promise<T> {
    const held = kept.get(key) ?? read();
    kept.set(key, held);
    return await held;
}

// invariant: an item no record holds is held by a manager that keeps no record (Bun, uv) when that manager, on the
// machine, lists its name among its globals, read once per plan as the user and compared as that manager compares
// names (`listsName`): it then stays there as a recorded one does, and a policy never installs a second copy beside it.
async function globallyHeld(
    context: Context,
    ways: readonly Method[],
    present: readonly string[],
    given: Holdings,
): Promise<string | undefined> {
    for (const one of ways) {
        const globals = providerOf(one.manager)?.globals;
        if (globals === undefined || !present.includes(one.manager)) {
            continue;
        }
        const names = await once(given.globals, one.manager, async () =>
            globals.names(await listing(context, given.machine, ...globals.asks)),
        );
        if (one.names.some((name) => listsName(globals, names, name))) {
            return one.manager;
        }
    }
    return undefined;
}

// value: the manager an item is held by: its record's, else that of a manager present whose globals hold it; seen
// for an app neither holds that is seen where it says.
export async function heldBy(
    context: Context,
    item: {
        readonly recorded: string | undefined;
        readonly ways: readonly Method[];
        readonly found: readonly string[];
        readonly sign: InstalledIf | undefined;
    },
    given: Holdings,
): Promise<{ readonly held?: string | undefined; readonly seen: boolean }> {
    const held = item.recorded ?? (await globallyHeld(context, item.ways, item.found, given));
    return {
        held,
        seen: held === undefined && (await seenBy(context, item.sign, given.machine)),
    };
}
