import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Cleaned, Space } from '../../contract/documents.ts';
import { hostFailed } from '../../contract/modes.ts';
import type { Cleanup } from '../domain/machine.ts';
import type { Host } from './gateway/host.ts';
import { hosting } from './shown.ts';

type Sample = { readonly device: string; readonly free: number };

function delta(before: Sample | undefined, after: Sample | undefined): readonly Space[] {
    if (!before || !after || before.device !== after.device) {
        return [];
    }
    return [
        {
            device: before.device,
            before: before.free,
            after: after.free,
            change: after.free - before.free,
        },
    ];
}

// invariant: the guests share one VM store. Measure that filesystem once on each side of the
// operation. A missing sample or a different device cannot establish even a zero change.
export async function measured(context: Context, host: Host, selected: Cleanup): Promise<Cleaned> {
    const deleted: string[] = [];
    const { running } = selected;
    if (selected.deleted.length === 0) {
        return { deleted, running };
    }
    const before = await host.space?.(context).catch(() => undefined);
    try {
        for (const name of selected.deleted) {
            await hosting(name, host.delete(context, name));
            deleted.push(name);
        }
    } catch (error) {
        if (deleted.length === 0 || !host.space) {
            throw error;
        }
        const after = await host.space(context).catch(() => undefined);
        const [change] = delta(before, after);
        const detail = change
            ? `${change.device} free bytes changed by ${change.change}`
            : 'space change unknown';
        const mode = held(error)?.mode ?? hostFailed;
        throw mode.because(`removed ${deleted.join(', ')}, ${detail}`, error);
    }
    if (!host.space) {
        return { deleted, running };
    }
    const after = await host.space(context).catch(() => undefined);
    return { deleted, running, space: delta(before, after) };
}
