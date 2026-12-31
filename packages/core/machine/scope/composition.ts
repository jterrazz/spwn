import type { Key } from '../../extension/key.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { identityOf, provedBy } from '../hypervisor/contract/hypervisor.ts';
import type { Fleet } from './internal/application/gateway.ts';
import { keysOf } from './internal/application/keys.ts';
import { Standing } from './internal/application/standing.ts';
import { Granting } from './internal/infrastructure/rows/rows.ts';

// value: the store of what each machine was given, which the engine declares to the memory.
export { store } from './internal/infrastructure/rows/rows.ts';

// value: what the brick is handed: the shelf of the memory, the machine of a name, the clock, and what opens the
// machines of this Mac, which the fleet sets once it is made.
type Given = Pick<Fleet, 'find' | 'now'> & {
    readonly builds: { open?: (context: Context) => Promise<Parameters<typeof identityOf>[0]> };
    readonly shelf: Shelf;
};

// invariant: a file system gives numbers again, so the live identity must hold its sixth part, the instant of the disk.
function same(kept: string, live: string): boolean {
    return live.split('/').length === 6 && provedBy(kept, live) === 'same';
}

// invariant: the brick reads its two keys of a Machinefile, plans, keeps and withdraws them, and decides nothing by
// them: no part of this version asks what a machine may do. With no fleet to read a disk by, no disk is told.
export function compose({ builds, find, now, shelf }: Given): readonly Key[] {
    const fleet: Fleet = {
        disk: async (context, id) => {
            const guests = await builds.open?.(context);
            return guests === undefined ? '' : await identityOf(guests, context, id);
        },
        find,
        now,
        same,
    };
    return keysOf(new Standing(new Granting(shelf), fleet));
}
