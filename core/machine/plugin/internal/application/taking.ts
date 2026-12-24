import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { App } from '../../../../plugin/manifest.ts';
import type { Install } from '../../contract/documents.ts';
import { entries, fits, managersOf } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { removes, removesAsRoot, undoes } from '../domain/steps.ts';
import { unfollowed } from './following.ts';
import { manifestOf } from './giving.ts';
import { inventoryOf } from './held.ts';
import { unlinked } from './linked.ts';
import type { Act, Notice } from './planning.ts';
import type { Handed } from './reading.ts';
import { copies } from './receipts.ts';
import type { Left } from './receipts.ts';
import { brought, simulated } from './simulated.ts';
import { systemOf } from './system.ts';

// invariant: a copy that stays because nobody knows who installed it is asked for no longer by Spwn's own file of its
// manager, once no plugin needs it: that file never decides what the machine runs for a plugin that is gone.
async function released(
    context: Context,
    machine: Machine,
    stays: readonly Left[],
): Promise<readonly Act[]> {
    const acts: Act[] = [];
    for (const { moved, name, plugin, way, why } of stays) {
        const release = providerOf(way)?.release;
        const theirs = why === 'first' || why === 'unknown';
        if (release !== undefined && theirs && moved !== true) {
            const { installed } = await inventoryOf(context, machine, way);
            acts.push(
                ...(installed(name)
                    ? [{ fetched: false, plugin, step: release(name, plugin) }]
                    : []),
            );
        }
    }
    return acts;
}

// value: the step that takes back what a script did on this system, for a plugin that says how; none for any other way.
async function undone(
    context: Context,
    { handed, machine }: { readonly handed: Handed; readonly machine: Machine },
    { plugin, way }: Install,
    app: App | undefined,
): Promise<readonly Act[]> {
    const ways = way === 'script' && app !== undefined ? entries(app) : [];
    if (app === undefined || ways.every((one) => one.removal === undefined)) {
        return [];
    }
    const system = await systemOf(context, machine, handed.wait);
    return ways
        .filter((one) => fits(one, system))
        .flatMap((one) => undoes(plugin, app, one))
        .map((step) => ({ fetched: false, plugin, step }));
}

// invariant: only matching receipts for packages nobody else needs can reach simulation. What followed the install goes
// before its package, whose program takes it back.
export async function takings(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install,
    needed: (name: string) => boolean,
): Promise<{
    readonly acts: readonly Act[];
    readonly notices: readonly Notice[];
    readonly stays: readonly Left[];
}> {
    const { handed, machine } = at;
    const { names, plugin, way } = record;
    const { taken, stays } = await copies(context, machine, record, needed);
    const along = await simulated(
        context,
        machine,
        { record, taken },
        async (wider) => !wider.some(needed) && (await brought(context, machine, taken, wider)),
    );
    const manifest = await manifestOf(context, handed.library, plugin);
    const app = manifest?.app;
    const asRoot = app !== undefined && removesAsRoot(app, way, record.names, entries(app));
    const acts = removes(plugin, way, taken, { along, asRoot }).map((step, index) => ({
        taking: {
            along,
            names: way === 'apt' ? taken : taken.slice(index, index + 1),
            record,
        },
        fetched: false,
        plugin,
        step,
    }));
    const asked = { manages: managersOf(manifest), names, way };
    const follows = names.some(needed)
        ? { acts: [], notices: [] }
        : await unfollowed(context, machine, { asked, plugin, wait: handed.wait });
    const back = await undone(context, at, record, app);
    const left = await unlinked(context, machine, record, taken);
    return {
        acts: [...follows.acts, ...acts, ...back, ...(await released(context, machine, stays))],
        notices: [...follows.notices, ...left],
        stays,
    };
}
