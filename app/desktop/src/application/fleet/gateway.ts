import type { EngineLine } from '../gateway/engine.ts';
import type {
    Account,
    Awake,
    BackgroundJob,
    Network,
    Secret,
    Serving,
    Storage,
} from './exposed.ts';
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
    Plan,
    Rules,
    Series,
    Span,
    ThisDevice,
} from './model.ts';
import type { Attempt, Follow, Served, Waiting } from './read.ts';

// value: what the owner answered a confirmation: the yes, or the name typed for an act that asks one.
export type Answer = { readonly kind: 'typed'; readonly name: string } | { readonly kind: 'yes' };

// value: the act that leads on from what another became, with the verb of its button; it asks its own question first.
export type Offer = { readonly call: Call; readonly verb: string };

// value: what an act became once it ran: done, with the live line that says it; or refused in a sentence with the number
// value: of machines already created when part of a batch succeeded.
export type Ran =
    | {
          readonly offer?: Offer;
          readonly kind: 'done';
          readonly said: string;
          readonly guests?: readonly Guest[];
          readonly applied?: {
              readonly steps: readonly string[];
              readonly machine: string;
              readonly file: string;
              readonly digest: string;
          };
          readonly checks?: {
              readonly machine: string;
              readonly ready: boolean;
              readonly installed: readonly string[];
          };
      }
    | {
          readonly seen?: string;
          readonly completed?: number;
          readonly unfollowed?: true;
          readonly offer?: Offer;
          // value: refused before it was sent, on a list not read again: the same act may pass once it is.
          readonly old?: true;
          readonly kind: 'refused';
          readonly said: string;
      };

export type Choice = {
    readonly name: string;
    readonly all?: string;
    readonly shared?: string;
    readonly machines: readonly {
        readonly machine: string;
        readonly from: string;
        readonly value?: string;
        readonly resolved?: string;
        readonly unknown: boolean;
        readonly pending: boolean;
    }[];
};

// value: the fleet as the new window reads it, one subscription per read: the fixture answers it in memory, the engine
// value: adapter through the engine's calls. A read no engine call serves answers unserved on the engine source, and
// value: so does `usual`, how long an act usually takes, which only the fixture says (the demo's durations). What an
// value: extension exposes on one place (its accounts, its awake, its network, its passwords, its serving, its storage,
// value: its usage) is read by the place's id, a device's or a machine's.
export type CreationDefaults = Partial<Record<'cpus' | 'disk' | 'image' | 'memory', string>>;
export type Guest = { readonly id: string; readonly name: string; readonly state: string };
export type Tool = { readonly name: string; readonly version?: string; readonly via?: string };
// value: what one step of a plan is for: the plugin it installs when it only installs one, and the engine's sentence.
// invariant: words for the owner alone. Only `installation` can match what a press approved.
export type Part = { readonly says: string; readonly plugin?: string; readonly version?: string };
export type Preview = Plan & {
    readonly holds?: { readonly file: string | undefined; readonly parts: readonly Part[] };
    readonly installation?: {
        readonly file: string;
        readonly machine: string;
        readonly tools: readonly Required<Tool>[];
    };
};
export type Job = {
    readonly file: string;
    readonly snapshot: string;
    readonly defaults: CreationDefaults;
    readonly tools: readonly Tool[];
    readonly packs: readonly string[];
};
export type Progress = (operation: Operation, index: number) => void;
export type Fleet = {
    readonly job?: (file: string) => Promise<Job | undefined>;
    readonly verify?: (job: Job, guest: Guest, claim: Operation) => Promise<boolean>;
    readonly defaults?: (file: string) => Follow<CreationDefaults>;
    readonly rulesFor?: (id: string) => Follow<Served<Rules>>;
    readonly accounts: (place: string) => Follow<Served<readonly Account[]>>;
    readonly automations: (place: string) => Follow<Served<readonly BackgroundJob[]>>;
    readonly awake: (device: string) => Follow<Served<Awake>>;
    readonly built: (name: string, call?: Call) => boolean;
    readonly device: Follow<ThisDevice>;
    readonly devices: Follow<readonly Device[]>;
    // invariant: true once the machines were read again after the last act. An act on a guest waits for it.
    readonly fresh?: () => Promise<boolean>;
    readonly engine: Follow<EngineLine>;
    readonly extensions: Follow<readonly Extension[]>;
    readonly health: Follow<Served<readonly MachineChecks[]>>;
    readonly hypervisor: Follow<Hypervisor>;
    readonly images: Follow<readonly Image[]>;
    readonly journal: Follow<Served<readonly JournalEntry[]>>;
    readonly leftovers: Follow<Served<readonly Leftover[]>>;
    readonly library: Follow<readonly LibraryEntry[]>;
    readonly canReview?: (id: string) => boolean;
    readonly machinefile: (machine: string) => Follow<MachineMachinefile>;
    readonly needs: Follow<readonly Need[]>;
    readonly network: (place: string) => Follow<Served<Network>>;
    readonly operations: Follow<readonly Operation[]>;
    readonly passwords: (place: string) => Follow<Served<readonly Secret[]>>;
    readonly permissions: Follow<readonly Permission[]>;
    readonly upkeep?: Follow<string>;
    readonly choices?: Follow<readonly Choice[]>;
    readonly preview?: (
        machine: string,
        only: string | undefined,
        remove: boolean,
        attempt?: Attempt,
    ) => Promise<Preview>;
    readonly rules: Follow<Served<Rules>>;
    readonly waiting?: Waiting;
    readonly run: (
        call: Call,
        answer: Answer,
        attempt?: Attempt,
        progress?: Progress,
    ) => Promise<Ran>;
    readonly servers: (place: string) => Follow<Served<Serving>>;
    readonly source: 'engine' | 'fixture';
    readonly storage: (place: string) => Follow<Served<Storage>>;
    readonly usage: (machine: string, metric: Metric, span: Span) => Follow<Served<Series>>;
    readonly usual: (call: Call) => Served<number>;
};
