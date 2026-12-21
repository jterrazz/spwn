import type { Served } from './read.ts';
import type { SettingLevel } from './scope.ts';

export type System = 'linux' | 'macos';

export type Reach = 'away' | 'ok';

// value: how long a machine is kept: by the owner, until its upkeep deletes it, or always running.
export type Life = 'always on' | 'kept' | 'temporary';

// value: the source's power state, including states this window does not yet know.
export type Power = string;

// value: whether a machine's agent answers.
export type Agent = 'ok' | 'silent';

// value: a machine's id, name, device and power, plus the details its source serves.
export type Machine = {
    readonly address: Served<string>;
    readonly agent: Served<Agent>;
    readonly colour: Served<string>;
    readonly cpu: Served<number>;
    readonly cpus: Served<number>;
    readonly device: string;
    readonly disk: Served<number>;
    readonly diskFree: Served<number>;
    readonly id: string;
    readonly ip: Served<string>;
    readonly life: Served<Life>;
    readonly machinefile: Served<string>;
    readonly memory: Served<number>;
    readonly name: string;
    readonly power: Power;
    readonly purpose: Served<string>;
    readonly system: Served<System>;
    readonly up: Served<string>;
    readonly user: Served<string>;
};

// value: one computer of the owner's that runs Spwn, with its machines; a paired device's machines are unserved while
// value: no call reaches them.
export type Device = {
    readonly linked?: boolean;
    readonly address: Served<string>;
    readonly cpu: Served<number>;
    readonly cpus: Served<number>;
    readonly disk: Served<number>;
    readonly diskFree: Served<number>;
    readonly id: string;
    readonly kept: Served<number>;
    readonly lastSeen: Served<number>;
    readonly local: boolean;
    readonly machinefile: Served<string>;
    readonly machines: Served<readonly Machine[]>;
    readonly memory: Served<number>;
    readonly model: Served<string>;
    readonly name: string;
    readonly purpose: Served<string>;
    readonly reach: Served<Reach>;
    readonly system: Served<System>;
    readonly up: Served<string>;
    readonly user: Served<string>;
    readonly version: Served<string>;
};

// value: when a need is to be met: now, soon, or it can wait.
export type Band = 'now' | 'wait' | 'will';

// value: a call as the engine names it, with its inputs by name.
export type Call = {
    readonly windowDevice?: string;
    readonly ruleNeedsYes?: true;
    readonly level?: SettingLevel;
    readonly inputs: Readonly<Record<string, readonly string[] | string>>;
    readonly name: string;
};

// value: the confirmed act, page or place where the owner can meet a need.
export type Resolution =
    | { readonly call: Call; readonly kind: 'act'; readonly verb: Served<string> }
    | { readonly kind: 'go'; readonly route: string; readonly verb: string }
    | { readonly kind: 'place'; readonly where: string };

// value: one thing that needs the owner: its band, the machine it is about (none for the fleet), its verdict and its
// value: sentence, how it is met, and at most one alternative link; `unread` when its check could not be read at all.
export type Need = {
    readonly alternative?: { readonly label: string; readonly route: string };
    readonly band: Band;
    readonly id: string;
    readonly machine?: string;
    readonly resolution: Resolution;
    readonly sentence: string;
    readonly text: string;
    readonly unread?: true;
};

export type CheckState = 'checking' | 'fail' | 'pass' | 'unread';

// value: how a failing setting is fixed: a verb Spwn runs, or a place where the owner fixes it.
export type Fix = { readonly tab?: string; readonly where: string } | { readonly verb: string };

export type Check = {
    readonly area: string;
    readonly at: number;
    readonly check: string;
    readonly fix: Fix;
    readonly have: string;
    readonly id: string;
    readonly name: string;
    readonly state: CheckState;
    readonly want: string;
};

export type Drift = {
    readonly have: string;
    readonly kind: 'Install' | 'Update';
    readonly name: string;
    readonly want: string;
};

// value: a program installed by hand that the Machinefile does not declare.
export type Extra = { readonly have: string; readonly name: string };

// value: the plan an apply would run on one machine, as the engine read it: each step in its words, and the digest that
// value: names this plan alone, which the apply is then handed so that only the plan shown runs.
export type Plan = {
    readonly keys?: readonly string[];
    readonly digest: string;
    readonly steps: readonly string[];
};

// value: the Machinefile one machine follows, as its tab reads it: the file, whether the machine matches it, its
// value: checks, the programs that differ and the ones installed by hand.
export type MachineMachinefile = {
    readonly follows?: boolean;
    readonly checked?: number;
    readonly checks: Served<readonly Check[]>;
    readonly drift: Served<readonly Drift[]>;
    readonly extras: Served<readonly Extra[]>;
    readonly file: Served<string>;
    readonly machine: string;
    readonly matches: Served<boolean>;
    readonly plan?: Plan;
    readonly refused?: string;
    readonly source: Served<string>;
};

export type MachineChecks = {
    readonly at?: number;
    readonly checks: readonly Check[];
    readonly device: string;
    readonly machine: string;
    readonly machinefile: string;
};

export type RuleKind = 'Blocks' | 'Reports' | 'Takes action';

export type RuleRun = {
    readonly at: number;
    readonly count: number;
    readonly failed?: number;
    readonly retried?: number;
};

export type Rule = {
    readonly caveat?: string;
    readonly id?: string;
    readonly kind: RuleKind;
    readonly last: RuleRun | undefined;
    readonly on: boolean;
    readonly sentence: string;
};

export type Rules = { readonly rules: readonly Rule[]; readonly upkeep: string };

export type JournalEntry = {
    readonly call?: string;
    readonly sentence?: string;
    readonly actor?: string;
    readonly took?: number;
    readonly output?: string;
    readonly at: number;
    readonly duration: number;
    readonly night?: boolean;
    readonly result?: string;
    readonly rule?: number | string;
    readonly what: string;
    readonly where: string;
    readonly who: string;
};

// value: one Machinefile of the Library: what every source serves (its id, name, sentence, source and kind), then what
// value: only the fixture invents.
export type LibraryEntry = {
    readonly accounts: Served<readonly (readonly [id: string, name: string])[]>;
    readonly disk: Served<number>;
    readonly file: Served<string>;
    readonly folders: Served<readonly string[]>;
    readonly guardrails: Served<readonly string[]>;
    readonly icon: Served<string>;
    readonly id: string;
    readonly kind: string;
    readonly licence: Served<string | undefined>;
    readonly life: Served<Life>;
    readonly memory: Served<number>;
    readonly name: string;
    readonly programs: Served<readonly (readonly [name: string, version: string])[]>;
    readonly proof: Served<'preview' | 'proven' | 'yours'>;
    readonly sentence: string;
    readonly shipped: Served<boolean>;
    readonly source: string;
    readonly system: Served<System>;
    readonly tags: Served<readonly string[]>;
    readonly work: Served<
        readonly (readonly [id: string, name: string, want: string, check: string])[]
    >;
};

// value: the values of one extension at each level: all machines, a device and its machines, one machine.
export type Levels = {
    readonly all?: string;
    readonly devices: Readonly<Record<string, string>>;
    readonly machines: Readonly<Record<string, string>>;
};

export type Extension = {
    readonly deviceOnly: Served<boolean>;
    readonly icon: string;
    readonly id: string;
    readonly levels: Served<Levels>;
    readonly name: string;
    readonly summary: string;
    readonly tab: boolean;
};

export type Metric = 'cpu' | 'memory';

export type Span = '1h' | '6m' | '24h';

// value: a usage series: its bars, oldest first, and the top of its scale; `gaps` names the bars never measured, each
// value: holding the measure nearest before it, so that none is ever read as a zero.
export type Series = {
    readonly cores?: number;
    readonly disk?: { readonly free: number; readonly total: number };
    readonly bars: readonly number[];
    readonly gaps?: readonly number[];
    readonly max: number;
};

export type ImageState = 'absent' | 'fetching' | 'here' | 'older';

export type Image = {
    readonly name: string;
    readonly size: Served<number>;
    readonly state: ImageState;
    readonly system: string;
    readonly usedBy: Served<readonly string[]>;
};

// value: a disk a deleted machine left on a device, and its size.
export type Leftover = {
    readonly device: string;
    readonly machine: string;
    readonly size: Served<number>;
};

// value: the hypervisor that runs the machines of this device, as hypervisor.show says it: its name; how the engine
// value: holds its copy, `trusted`, `untrusted`, `not-placed` or `not-read`; and the version its copy says, only for a
// value: copy the engine would run and only when it says one.
export type Hypervisor = {
    readonly name: string;
    readonly trust: string;
    readonly version?: string;
};

// value: this device as devices.show says it when no device is named: its key's fingerprint, never its key, and the
// value: channels a device may be paired for.
export type ThisDevice = {
    readonly chip?: string;
    readonly cores?: number;
    readonly memoryBytes?: number;
    readonly uptimeSeconds?: number;
    readonly channels: readonly string[];
    readonly fingerprint: string;
};

export type Permission = {
    readonly name: string;
    readonly reason: string;
    readonly required: boolean;
    readonly state: string;
};

// value: one step of an operation: its name, and how long it usually takes when the source knows.
export type OperationStep = { readonly name: string; readonly usual: Served<number> };

// value: an act that lasts: its target, its label while it runs, the word said when it ends, its steps, the step it is
// value: on, when it started and when that step started, when it ended, what the live line said, and whether it may be
// value: cancelled.
export type Operation = {
    readonly cancellable: boolean;
    readonly ended?: number;
    readonly id: string;
    readonly label: string;
    readonly said?: string;
    readonly spawn: boolean;
    readonly started: number;
    readonly step: number;
    readonly stepStarted: Served<number>;
    readonly steps: readonly OperationStep[];
    readonly target: string;
};
