import type {
    Device,
    LibraryEntry,
    MachineChecks,
    Metric,
    Need,
    Operation,
    Series,
} from '../../../../../application/fleet/model.ts';
import type { Served } from '../../../../../application/fleet/read.ts';

// value: what the Machines page is drawn from: the fleet's reads as they were last answered; `health` is undefined
// value: while it is not read, and `usage` answers a series only when the source serves it.
export type Seen = {
    readonly devices: readonly Device[];
    readonly health: Served<readonly MachineChecks[]> | undefined;
    readonly library: readonly LibraryEntry[];
    readonly needs?: readonly Need[];
    readonly now: number;
    readonly operations: readonly Operation[];
    readonly usage: (id: string, metric: Metric) => Series | undefined;
};
