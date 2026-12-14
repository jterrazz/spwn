import type { Device, LibraryEntry, Operation } from '../../../../../application/fleet/model.ts';
import type { Query, Route } from '../../../../../application/routes/route.ts';

// value: what the gallery is drawn from: the fleet as last read, the address's filters, and what it opens and asks.
export type Galleried = {
    readonly devices: readonly Device[];
    readonly docs: () => void;
    readonly entries: readonly LibraryEntry[];
    readonly filter: (query: Query) => void;
    readonly open: (route: Route) => void;
    readonly operations: readonly Operation[];
    readonly query: Query;
    readonly spawn: (entry: LibraryEntry) => void;
};

export type Shown = 'cards' | 'files';
