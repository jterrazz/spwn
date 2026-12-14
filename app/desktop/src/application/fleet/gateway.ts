import type { EngineLine } from '../gateway/engine.ts';
import type {
    Call,
    Device,
    Extension,
    Hypervisor,
    Image,
    JournalEntry,
    Leftover,
    LibraryEntry,
    MachineChecks,
    MachineMachinefile,
    Metric,
    Need,
    Operation,
    Permission,
    Rules,
    Series,
    Span,
    ThisDevice,
} from './model.ts';
import type { Follow, Served } from './read.ts';

// value: what the owner answered a confirmation: the yes, or the name typed for an act that asks one.
export type Answer = { readonly kind: 'typed'; readonly name: string } | { readonly kind: 'yes' };

// value: what an act became once it ran: done, with the live line that says it; or refused, in a sentence.
export type Ran =
    | { readonly kind: 'done'; readonly said: string }
    | { readonly kind: 'refused'; readonly said: string };

// value: the fleet as the new window reads it, one subscription per read: the fixture answers it in memory, the engine
// value: adapter through the engine's calls. A read no engine call serves answers unserved on the engine source, and
// value: so does `usual`, how long an act usually takes, which only the fixture says (the demo's durations).
export type Fleet = {
    readonly built: (name: string, call?: Call) => boolean;
    readonly device: Follow<ThisDevice>;
    readonly devices: Follow<readonly Device[]>;
    readonly engine: Follow<EngineLine>;
    readonly extensions: Follow<readonly Extension[]>;
    readonly health: Follow<Served<readonly MachineChecks[]>>;
    readonly hypervisor: Follow<Hypervisor>;
    readonly images: Follow<readonly Image[]>;
    readonly journal: Follow<Served<readonly JournalEntry[]>>;
    readonly leftovers: Follow<Served<readonly Leftover[]>>;
    readonly library: Follow<readonly LibraryEntry[]>;
    readonly machinefile: (machine: string) => Follow<MachineMachinefile>;
    readonly needs: Follow<readonly Need[]>;
    readonly operations: Follow<readonly Operation[]>;
    readonly permissions: Follow<readonly Permission[]>;
    readonly rules: Follow<Served<Rules>>;
    readonly run: (call: Call, answer: Answer) => Promise<Ran>;
    readonly source: 'engine' | 'fixture';
    readonly usage: (machine: string, metric: Metric, span: Span) => Follow<Served<Series>>;
    readonly usual: (call: Call) => Served<number>;
};
