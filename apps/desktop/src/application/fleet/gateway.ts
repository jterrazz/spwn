import type { EngineLine } from '../gateway/engine.ts';
import type { Change } from './changed.ts';
import type {
    Account,
    Awake,
    BackgroundJob,
    Left,
    Network,
    Secret,
    Serving,
    Standing,
    Storage,
} from './exposed.ts';
import type { Foreseen } from './foreseen.ts';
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
import type { Attempt, Follow, Hearing, Served, Waiting } from './read.ts';
import type { Proof, Shown } from './shown.ts';

// value: an account a computer is ready to use and nobody signed in to yet: the key of its service where the engine can
// value: open its sign-in, the command its own check gives, and whether the last look could not say.
export type SignIn = {
    readonly name: string;
    readonly command?: string;
    readonly service?: string;
    readonly unknown?: true;
};

// value: what the Library says of one file beyond its line: what it names, what it can do, the accounts its own work
// value: waits for and what its sample does before any of them. The last three are left out when it says none.
export type About = {
    readonly names: readonly string[];
    readonly sample?: string;
    readonly skills: readonly { readonly name: string; readonly summary: string }[];
    readonly waits: readonly string[];
};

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
          // value: the apps an update moved, as the engine answered them.
          readonly moved?: readonly string[];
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
              readonly waits?: readonly SignIn[];
              // value: the accounts read as signed in, and those no look could tell, when nothing else is wrong.
              readonly signed?: readonly string[];
              readonly unread?: readonly string[];
              // value: what is neither in order nor an account, by the names the engine gives.
              readonly wrong?: readonly string[];
          };
      }
    | {
          readonly seen?: string;
          readonly completed?: number;
          readonly unfollowed?: true;
          readonly offer?: Offer;
          // value: nothing was done, and the same question is asked again for what is there now.
          readonly again?: Omit<Shown, 'name'>;
          // value: nothing was made: what the owner was shown is not what the engine holds, and is read again.
          readonly stale?: true;
          // value: refused before it was sent, on a list not read again: the same act may pass once it is.
          readonly old?: true;
          // value: the Mac that was tried gave no answer: it is still away, and nothing else went wrong.
          readonly unanswered?: true;
          // value: the code of a sign-in was not used while it lasted: only a new one goes on.
          readonly expired?: true;
          // value: what was cancelled is not known to have ended, which its person is told.
          readonly lasting?: true;
          // value: the sheet it ran in, or its notice, said it: whoever asked for it says nothing more.
          readonly told?: true;
          // value: the person who asked cancelled it: nothing failed.
          readonly cancelled?: true;
          readonly kind: 'refused';
          readonly said: string;
      };

type Failed = Extract<Ran, { kind: 'refused' }> & { readonly cancelled?: never };

// invariant: an act its person cancelled is no failure: nothing draws it as one.
export const failedOf = (ran: Ran): ran is Failed =>
    ran.kind === 'refused' && ran.cancelled !== true;

// value: a shared source the Library lists no file of: its clone moved since it was read, or it could not be read.
export type Unlisted = { readonly moved: boolean; readonly name: string };

// value: why a folder is not read: nothing stands at its path, macOS keeps the app out, the rights of the person do,
// value: others can change it, another user owns it, a link is in its place or in it, its path leads elsewhere now, or
// value: another cause, in the engine's words.
export type Unheard =
    | { readonly kind: 'another' | 'link' | 'macos' | 'missing' | 'moved' | 'others' | 'rights' }
    | { readonly kind: 'other'; readonly said: string };

// value: one Machinefile of a folder: its reference, its name there, and what is wrong in it.
export type FolderFile = {
    readonly faults: readonly string[];
    readonly id: string;
    readonly name: string;
    readonly sentence: string;
    readonly title?: string;
};

// value: where the Library finds Machinefiles: a folder of this Mac, with its `path`, `own` when it is the person's, or
// value: a source shared at an address, which has none. `faults` is what is wrong beside its files, and `expects` the
// value: name its files call it by when another folder had it first.
export type Folder = {
    readonly expects?: string;
    readonly faults: readonly string[];
    readonly files: readonly FolderFile[];
    readonly name: string;
    readonly own: boolean;
    readonly path?: string;
    readonly unheard?: Unheard;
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

// value: why a machine is overloaded, as the engine says it: the programs that explain it, the heaviest first, with
// value: the seconds they were read over; or the engine's own words when none does, `unknown` when it could
// value: not tell; or nothing, once it is over.
export type Cause = {
    readonly over?: number;
    readonly programs: readonly { readonly name: string; readonly share: number }[];
    readonly unknown?: true;
    readonly why?: string;
};

// value: the fleet as the new window reads it, one subscription per read: the fixture answers it in memory, the engine
// value: adapter through the engine's calls. A read no engine call serves answers unserved on the engine source, and
// value: so does `usual`, how long an act or the named part of it usually takes, while the journal last read holds too
// value: few runs like it. What an
// value: extension exposes on one place (its accounts, its awake, its network, its passwords, its serving, its storage,
// value: its usage) is read by the place's id, a device's or a machine's.
export type CreationDefaults = Partial<Record<'cpus' | 'disk' | 'image' | 'memory', string>>;
export type Guest = { readonly id: string; readonly name: string; readonly state: string };
export type Tool = { readonly name: string; readonly version?: string; readonly via?: string };
export type Preview = Plan & {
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
    readonly foreseen?: Foreseen | undefined;
};
// value: the real plan of a computer held to the preview it was created with, and each difference in the engine's words.
type Covered = {
    readonly covered: boolean;
    readonly differences: readonly Change[];
    readonly plan: Preview;
};
// value: the host a device's name leads to, read before its link is asked, or why it was not read.
export type Aimed = { readonly host: string } | { readonly said: string };
export type Progress = (operation: Operation, index: number) => void;
// value: a machine as the engine knows it now, with the mark that goes back with the word when it has one.
export type Known = { readonly mark?: string; readonly name?: string; readonly proof?: Proof };
// value: what an act would do, and the engine's mark of what that was read from, which goes back with the answer.
// value: a link's plan also says the host it goes to.
export type Marked = {
    readonly host?: string;
    readonly mark: string;
    readonly steps: readonly string[];
};
export type Fleet = {
    readonly aimed: (name: string) => Promise<Aimed>;
    // value: what an act would do, step by step in the engine's words; it changes nothing, and throws why it cannot.
    readonly plan?: (call: Call, attempt?: Attempt) => Promise<Marked>;
    readonly standing?: (extension: string, place: string) => Follow<Served<Standing>>;
    readonly left?: (place: string) => Follow<Served<Left | undefined>>;
    // value: what an act is about, a machine of this device or an image, read again for its question; none when nothing
    // value: answered.
    readonly known?: (call: Call) => Promise<Known | undefined>;
    readonly job?: (file: string) => Promise<Job | undefined>;
    readonly verify?: (job: Job, guest: Guest, claim: Operation) => Promise<boolean>;
    readonly covered?: (
        machine: string,
        seen: { readonly digest: string; readonly press: string },
        attempt?: Attempt | Hearing,
    ) => Promise<Covered>;
    readonly about?: (file: string) => Follow<About>;
    readonly defaults?: (file: string) => Follow<CreationDefaults>;
    readonly rulesFor?: (id: string) => Follow<Served<Rules>>;
    readonly accounts: (place: string) => Follow<Served<readonly Account[]>>;
    readonly automations: (place: string) => Follow<Served<readonly BackgroundJob[]>>;
    readonly awake: (device: string) => Follow<Served<Awake>>;
    // invariant: read while a person looks at an overloaded machine alone, once a sample at most.
    readonly cause?: (machine: string) => Follow<Cause>;
    readonly built: (name: string, call?: Call) => boolean;
    readonly device: Follow<ThisDevice>;
    readonly devices: Follow<readonly Device[]>;
    // invariant: true once the machines were read again after the last act. An act on a guest waits for it.
    readonly fresh?: () => Promise<boolean>;
    // value: whether an act names a machine of a list not read again, which it waits for.
    readonly held?: (call: Call) => boolean;
    // invariant: waits for that list. Answers why the act cannot be asked on it: not read, the machine gone, or nothing
    // invariant: left to do; none when it can.
    readonly ready?: (call: Call) => Promise<Extract<Ran, { kind: 'refused' }> | undefined>;
    readonly engine: Follow<EngineLine>;
    readonly extensions: Follow<readonly Extension[]>;
    readonly health: Follow<Served<readonly MachineChecks[]>>;
    readonly hypervisor: Follow<Hypervisor>;
    readonly images: Follow<readonly Image[]>;
    // value: asks the linked Macs of those names whether they are on, for a page about them that opens. The devices say it.
    readonly look?: (names: readonly string[]) => void;
    readonly journal: Follow<Served<readonly JournalEntry[]>>;
    readonly leftovers: Follow<Served<readonly Leftover[]>>;
    readonly library: Follow<readonly LibraryEntry[]>;
    readonly folders: Follow<readonly Folder[]>;
    readonly unlisted?: Follow<readonly Unlisted[]>;
    readonly canReview?: (id: string) => boolean;
    // value: whether a machine follows a Machinefile, asked once: a machine at rest has nothing else of its file read.
    readonly followed?: (machine: string) => Follow<boolean>;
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
        attempt?: Attempt | Hearing,
    ) => Promise<Preview>;
    readonly rules: Follow<Served<Rules>>;
    readonly waiting?: Waiting;
    // value: what shows again the sheet of a sign-in this window asked, by its operation; none for one asked elsewhere.
    readonly waited?: (operation: string) => (() => void) | undefined;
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
    readonly usual: (call: Call, part?: string) => Served<number>;
};
