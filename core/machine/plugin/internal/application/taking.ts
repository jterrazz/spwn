import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Install } from '../../contract/documents.ts';
import { entries } from '../domain/method.ts';
import { removes, removesAsRoot } from '../domain/steps.ts';
import { manifestOf } from './giving.ts';
import type { Act } from './planning.ts';
import type { Handed } from './reading.ts';
import { copies } from './receipts.ts';
import type { Left } from './receipts.ts';
import { simulated } from './simulated.ts';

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
    return { acts, stays };
}
