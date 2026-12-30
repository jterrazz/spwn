import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { Benches } from '../../application/benches.ts';
import type { BenchRecords } from '../../application/gateway/benches.ts';
import { sameCreation } from '../../domain/bench.ts';
import { throwaway } from '../../domain/inventory.ts';
import { forgetOf } from './forget.ts';
import type { Forgetting } from './forget.ts';
import { inventory, written } from './record.ts';
import type { Record } from './record.ts';

type Storage = {
    readonly shelf: Shelf;
    readonly book: Book<Record>;
    readonly forget: Forgetting | undefined;
};

// invariant: an amendment checks identity under the book's lock. The guest mark survives a loss of proof until removal.
function recordsOf(host: Storage): BenchRecords {
    return {
        inventory: async (context) => await inventory(host.shelf, context),
        current: async (context, id) => {
            const [one] = await host.book.get(context, id);
            return one?.ephemeral === true && one.id === id ? one : undefined;
        },
        withdraw: async (context, one, removing) => {
            await host.book.amend(context, one.id, (kept) => {
                if (!kept || !sameCreation(kept, one) || !throwaway(kept)) {
                    throw new Error('The bench changed before deletion.');
                }
                return written({ ...kept, completed: '', ...(removing ? { guest: '' } : {}) });
            });
        },
        forget: async (context, one) => {
            const [kept] = await host.book.get(context, one.id);
            if (!kept || !throwaway(kept) || !sameCreation(kept, one)) {
                throw new Error('The bench changed before it was forgotten.');
            }
            await host.book.delete(context, one.id);
            await forgetOf(context, kept, host.forget);
        },
    };
}

type Local = Storage & {
    readonly clock: () => Date;
    readonly open: (context: Context) => Promise<Hypervisor>;
};

export function benchesOn(host: Local, elapsed?: () => number): Benches {
    return new Benches({
        open: async (context) => await host.open(context),
        records: recordsOf(host),
        now: () => host.clock().getTime(),
        elapsed: () => {
            try {
                return elapsed?.() ?? Number.NaN;
            } catch {
                return Number.NaN;
            }
        },
    });
}
