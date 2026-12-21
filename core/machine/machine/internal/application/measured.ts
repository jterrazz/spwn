import { value, withValue } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Cleaned, Space } from '../../contract/documents.ts';
import { hostFailed } from '../../contract/modes.ts';
import type { Host } from './gateway/host.ts';

const receipt = Symbol('cleanup');

class Removals {
    readonly names: string[] = [];
}

export function removed(context: Context, name: string): void {
    const progress = value(context, receipt);
    if (progress instanceof Removals) {
        progress.names.push(name);
    }
}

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
export async function measured(
    context: Context,
    host: Host,
    cleanup: (asked: Context) => Promise<Cleaned>,
): Promise<Cleaned> {
    if (!host.space) {
        return await cleanup(context);
    }
    const progress = new Removals();
    const before = await host.space(context).catch(() => undefined);
    let result: Cleaned;
    try {
        result = await cleanup(withValue(context, receipt, progress));
    } catch (error) {
        if (progress.names.length === 0) {
            throw error;
        }
        const after = await host.space(context).catch(() => undefined);
        const [change] = delta(before, after);
        const detail = change
            ? `${change.device} free bytes changed by ${change.change}`
            : 'space change unknown';
        const mode = held(error)?.mode ?? hostFailed;
        throw mode.because(`removed ${progress.names.join(', ')}, ${detail}`, error);
    }
    if (result.deleted.length === 0) {
        return result;
    }
    const after = await host.space(context).catch(() => undefined);
    return { ...result, space: delta(before, after) };
}
