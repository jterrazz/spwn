import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type {
    Device,
    LibraryEntry,
    MachineChecks,
    Need,
    Operation,
} from '../../../../../application/fleet/model.ts';
import type { Route } from '../../../../../application/routes/route.ts';

// value: what a Machinefile's page is drawn from: the fleet as last read, and the acts it asks.
export type Opened = {
    readonly apply: (file: string) => void;
    readonly checks: readonly MachineChecks[];
    readonly date?: string | undefined;
    readonly devices: readonly Device[];
    readonly docs: () => void;
    readonly entry: LibraryEntry;
    readonly needs: readonly Need[];
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
    readonly source: Fleet['source'];
    readonly spawn: (entry: LibraryEntry) => void;
};
