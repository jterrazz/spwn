import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { entries } from '../domain/method.ts';
import { providerOf } from '../domain/providers/registry.ts';
import { removes, removesAsRoot } from '../domain/steps.ts';
import { manifestOf } from './giving.ts';
import { inventoryOf } from './held.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';
import { copies } from './receipts.ts';
import type { Left } from './receipts.ts';
import { simulated } from './simulated.ts';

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

// invariant: only matching receipts for packages nobody else needs can reach simulation.
export async function takings(
    context: Context,
    at: { readonly handed: Handed; readonly machine: Machine },
    record: Install,
    needed: (name: string) => boolean,
): Promise<{ readonly acts: readonly Act[]; readonly stays: readonly Left[] }> {
    const { handed, machine } = at;
    const { plugin, way } = record;
    const { taken, stays } = await copies(context, machine, record, needed);
    await simulated(context, machine, record, taken);
    const manifest = await manifestOf(context, handed.library, plugin);
    const app = manifest?.app;
    const asRoot = app !== undefined && removesAsRoot(app, way, record.names, entries(app));
    const acts = removes(plugin, way, taken, asRoot).map((step, index) => ({
        taking: { record, names: way === 'apt' ? taken : taken.slice(index, index + 1) },
        fetched: false,
        plugin,
        step,
    }));
    return { acts: [...acts, ...(await released(context, machine, stays))], stays };
}
