import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import { several } from '../../../../kernel/failure/several.ts';
import type { Cleaned, Left, Space } from '../../contract/documents.ts';
import { strange, unproved } from '../../contract/guests.ts';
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

// value: what became of each guest a cleanup selected: removed, left because it is not proved to be Spwn's, or why it
// was not removed.
type Removal = {
    readonly deleted: readonly string[];
    readonly left: readonly Left[];
    readonly missed: ReadonlyMap<string, FailureError>;
};

const doubts: ReadonlySet<string> = new Set([strange.code, unproved.code]);

// invariant: each guest is removed whatever the others did, unless the caller ended the call. A clean-up asks nobody a
// name, so a throwaway whose guest is not proved stays, and is said: it is no failure.
async function removed(context: Context, host: Host, names: readonly string[]): Promise<Removal> {
    const deleted: string[] = [];
    const left: Left[] = [];
    const missed = new Map<string, FailureError>();
    for (const name of names) {
        try {
            await hosting(name, host.delete(context, name));
            deleted.push(name);
        } catch (error) {
            const failure = held(error) ?? hostFailed.because(name, error);
            if (doubts.has(failure.mode.code)) {
                left.push({ machine: name, why: failure.mode.when });
            } else {
                missed.set(name, failure);
            }
            if (context.signal.aborted) {
                break;
            }
        }
    }
    return { deleted, left, missed };
}

// value: the failure of a cleanup: what was removed, every guest that was not, and those left unproved, each apart. A
// guest alone is its own failure.
function partly({ deleted, left, missed }: Removal, names: readonly string[], space: string) {
    const failures = [...missed.values()];
    const [first] = failures;
    if (first !== undefined && failures.length === 1 && deleted.length + left.length === 0) {
        return first;
    }
    const stays = names.filter((name) => missed.has(name));
    const said = [
        ...(deleted.length === 0 ? [] : [`removed ${deleted.join(', ')}`, space]),
        `not removed ${stays.join(', ')}`,
        ...(left.length === 0
            ? []
            : [`left ${left.map((one) => one.machine).join(', ')}, not proved to be Spwn's`]),
    ];
    return several(failures, said.join(', '));
}

// invariant: the guests share one VM store. Measure that filesystem once on each side of the
// operation. A missing sample or a different device cannot establish even a zero change, and one that removed nothing
// freed nothing: it says no space.
export async function measured(context: Context, host: Host, selected: Cleanup): Promise<Cleaned> {
    const { deleted: names, running } = selected;
    if (names.length === 0) {
        return { deleted: [], running };
    }
    const before = await host.space?.(context).catch(() => undefined);
    const removal = await removed(context, host, names);
    const went = removal.deleted.length > 0;
    const after = went ? await host.space?.(context).catch(() => undefined) : undefined;
    if (removal.missed.size > 0) {
        throw partly(removal, names, spaceSaid(before, after));
    }
    const deleted = [...removal.deleted];
    const left = removal.left.length === 0 ? {} : { left: removal.left };
    return {
        deleted,
        running,
        ...left,
        ...(host.space && went ? { space: delta(before, after) } : {}),
    };
}
