import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { several } from '../../../../kernel/failure/several.ts';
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

function spaceSaid(before: Sample | undefined, after: Sample | undefined): string {
    const [change] = delta(before, after);
    return change
        ? `${change.device} free bytes changed by ${change.change}`
        : 'space change unknown';
}

// value: what became of each guest a cleanup selected: removed, or why it was not.
type Removal = {
    readonly deleted: readonly string[];
    readonly missed: ReadonlyMap<string, FailureError>;
};

// invariant: each guest is removed whatever the others did, unless the caller ended the call.
async function removed(context: Context, host: Host, names: readonly string[]): Promise<Removal> {
    const deleted: string[] = [];
    const missed = new Map<string, FailureError>();
    for (const name of names) {
        try {
            await hosting(name, host.delete(context, name));
            deleted.push(name);
        } catch (error) {
            missed.set(name, held(error) ?? hostFailed.because(name, error));
            if (context.signal.aborted) {
                break;
            }
        }
    }
    return { deleted, missed };
}

// value: the failure of a cleanup: what was removed, and every guest that was not. A guest alone is its own failure.
function partly({ deleted, missed }: Removal, names: readonly string[], space: string) {
    const failures = [...missed.values()];
    const [first] = failures;
    if (first !== undefined && failures.length === 1 && deleted.length === 0) {
        return first;
    }
    const left = `not removed ${names.filter((name) => !deleted.includes(name)).join(', ')}`;
    return several(
        failures,
        deleted.length === 0 ? left : `removed ${deleted.join(', ')}, ${space}, ${left}`,
    );
}

// invariant: the guests share one VM store. Measure that filesystem once on each side of the
// operation. A missing sample or a different device cannot establish even a zero change.
export async function measured(context: Context, host: Host, selected: Cleanup): Promise<Cleaned> {
    const { deleted: names, running } = selected;
    if (names.length === 0) {
        return { deleted: [], running };
    }
    const before = await host.space?.(context).catch(() => undefined);
    const removal = await removed(context, host, names);
    const after = await host.space?.(context).catch(() => undefined);
    if (removal.missed.size > 0) {
        throw partly(removal, names, spaceSaid(before, after));
    }
    const deleted = [...removal.deleted];
    return { deleted, running, ...(host.space ? { space: delta(before, after) } : {}) };
}
