import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Creation, InventoryEntry } from '../../domain/inventory.ts';

export type BenchGuests = Pick<Hypervisor, 'bearer' | 'delete' | 'guests' | 'identity'>;

export type BenchRecords = {
    readonly inventory: (context: Context) => Promise<readonly InventoryEntry[]>;
    readonly current: (context: Context, id: string) => Promise<Creation | undefined>;
    readonly withdraw: (context: Context, creation: Creation, removing: boolean) => Promise<void>;
    readonly forget: (context: Context, creation: Creation) => Promise<void>;
};

export type BenchHost = {
    readonly open: (context: Context) => Promise<BenchGuests>;
    readonly records: BenchRecords;
    readonly elapsed: () => number;
    readonly now: () => number;
};
