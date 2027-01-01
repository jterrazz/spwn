import type { App } from './apps.ts';
import type { Disk } from './exposed.ts';
import type { Maker } from './family.ts';
import type { Plan } from './plan.ts';
import type { Served } from './read.ts';
import type { SettingLevel } from './scope.ts';
import type { Proof, Shown } from './shown.ts';

export type { Disk, Image, Leftover } from './exposed.ts';
export type { Plan } from './plan.ts';

export type System = 'linux' | 'macos';

export type Reach = 'away' | 'ok';

// value: how long a machine is kept: by the owner, until its upkeep deletes it, or always running.
export type Life = 'always on' | 'kept' | 'temporary';

// value: the source's power state, including states this window does not yet know.
type Power = string;

// value: whether a machine's agent answers.
type Agent = 'ok' | 'silent';

// value: a machine's id, name, device and power, plus the details its source serves.
export type Machine = {
    // value: what this window asked of it and no list says yet, in a word.
    readonly doing?: string;
    readonly leftover?: Disk;
    readonly proof?: Proof;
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
    // value: the machine that made it, and nothing when a person did.
    readonly maker?: Maker;
    readonly memory: Served<number>;
    readonly name: string;
    readonly power: Power;
    readonly purpose: Served<string>;
    readonly system: Served<System>;
    readonly up: Served<string>;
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
    readonly version: Served<string>;
};

// value: a call as the engine names it, with its inputs by name.
export type Call = {
    readonly shown?: Shown;
    // value: the mark of each machine the act is on, by its id, as its question showed it.
    readonly marks?: Readonly<Record<string, string>>;
    readonly reviewedDisk?: Disk;
    readonly windowCheck?: string;
    readonly windowDevice?: string;
    readonly windowHost?: string;
    readonly windowService?: string;
    readonly unproved?: true;
    readonly ruleNeedsYes?: true;
    readonly level?: SettingLevel;
    readonly inputs: Readonly<Record<string, readonly string[] | string>>;
    readonly name: string;
};

// value: the confirmed act, page or place where the owner can meet a need.
type Resolution =
    | {
          readonly call: Call;
          readonly kind: 'act';
          // value: what the engine says to do by hand, when the act is one the window found for it.
          readonly otherwise?: string;
          readonly verb: Served<string>;
      }
    | { readonly kind: 'go'; readonly route: string; readonly verb: string }
    | { readonly kind: 'place'; readonly where: string };

// value: one thing that needs the owner: the machine it is about (none for the fleet), its verdict and its
// value: sentence, how it is met; `unread` when its check could not be read at all.
// invariant: `machine` is one the window lists. A need another Mac reported has `from` in its place, that Mac and its
// invariant: machine by name: it is never matched to a machine here, whatever its name, and it is met on that Mac.
export type Need = {
    readonly from?: { readonly mac: string; readonly machine?: string };
    readonly id: string;
    readonly machine?: string;
    readonly overloaded?: true;
    readonly resolution: Resolution;
    readonly sentence: string;
    readonly text: string;
    readonly unread?: true;
};

type CheckState = 'checking' | 'fail' | 'pass' | 'unread';

// value: how a failing setting is fixed: a verb Spwn runs, or a place where the owner fixes it.
export type Fix =
    | { readonly account?: string; readonly otherwise?: string; readonly verb: string }
    | { readonly tab?: string; readonly where: string };

export type Check = {
    readonly app?: App;
    readonly area: string;
    readonly at: number;
    readonly check: string;
    readonly fix: Fix;
    readonly have: string;
    readonly id: string;
    readonly name: string;
    readonly state: CheckState;
    readonly want: string;
    readonly why?: string;
};

export type Drift = {
    readonly have: string;
    readonly kind: 'Install' | 'Update';
    readonly name: string;
    readonly want: string;
};

// value: a program its Machinefile does not declare: installed by hand, or left by Spwn, which then names its plugin.
export type Extra = { readonly have: string; readonly name: string; readonly plugin?: string };

// value: the Machinefile one machine follows, as its tab reads it: the file, whether the machine matches it, its
// value: checks, the programs that differ and the ones installed by hand.
// value: `apart` counts what a Machinefile holds that is neither an app nor a check: its other settings that differ, and
// value: what this window does not know how to read.
export type MachineMachinefile = {
    readonly apart?: {
        readonly at: number;
        readonly changed: number;
        readonly unread: number;
    };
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

type RuleKind = 'Blocks' | 'Reports' | 'Takes action';

type RuleRun = {
    readonly at: number;
    readonly count: number;
    readonly failed?: number;
    readonly retried?: number;
};

export type Rule = {
    readonly inherited?: boolean;
    readonly caveat?: string;
    readonly id?: string;
    readonly kind: RuleKind;
    readonly last: RuleRun | undefined;
    readonly on: boolean;
    readonly sentence: string;
};

export type Rules = { readonly rules: readonly Rule[]; readonly upkeep: string };

// value: a Library file, its source and any declared job details.
export type LibraryEntry = {
    readonly title?: string;
    readonly checks?: Readonly<Record<string, string>>;
    readonly accounts: Served<readonly (readonly [id: string, name: string])[]>;
    readonly disk: Served<number>;
    readonly file: Served<string>;
    readonly folders: Served<readonly string[]>;
    readonly icon: Served<string>;
    readonly id: string;
    readonly kind: string;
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

export type Extension = {
    readonly deviceOnly: Served<boolean>;
    readonly icon: string;
    readonly id: string;
    readonly name: string;
    readonly summary: string;
    readonly tab: boolean;
};

export type { JournalEntry } from './entry.ts';
export type { Metric, Series, Span } from './series.ts';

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
type OperationStep = { readonly name: string; readonly usual: Served<number> };

// value: an act that lasts: its target, its label while it runs, its steps, the one it is on, when each started, when
// value: the act ended, what the live line said, and whether it may be cancelled.
export type Operation = {
    readonly asked?: Call;
    readonly part?: string;
    readonly state?: string;
    readonly cancellable: boolean;
    readonly ended?: number;
    readonly id: string;
    readonly label: string;
    readonly said?: string;
    // value: the page a sign-in waits at and its code, told while it waits and never drawn in the list.
    readonly shown?: { readonly address: string; readonly code?: string };
    readonly spawn: boolean;
    readonly started: number;
    readonly step: number;
    readonly stepStarted: Served<number>;
    readonly steps: readonly OperationStep[];
    readonly target: string;
};
