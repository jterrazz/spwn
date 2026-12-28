import type { Context } from '../kernel/confirmation/context.ts';
import type { Value as Secret } from '../kernel/secret/value.ts';
import type { Step, Values } from './vocabulary.ts';

// value: the id of the computer the program runs on, listed first among the machines it runs. No machine can take
// it: a machine's id is a slug, which has no capital and no space, and a name whose slug is This Mac's is refused.
export const thisMac = 'This Mac';

// value: what a command answered and how it ended. `bytes` is there only when what it printed is no UTF-8 text, which
// `output` then holds altered: they are what it printed, exactly.
export type Ran = {
    readonly bytes?: Uint8Array;
    readonly errors?: string;
    readonly output: string;
    readonly exit: number;
};

// value: an image of a machine fetched from a registry that no image and no build uses any more: its source, the
// megabytes it takes, left out when they cannot be read, whether Spwn is proved to have fetched it, and the machines
// that may share its disk: left out when none may, and empty when one may and nobody can say which. `stays` says why no
// free takes it and what would, in one clause; left out when a free does.
export type Fetched = {
    readonly ours: boolean;
    readonly source: string;
    readonly stays?: string;
    readonly taken?: number;
    readonly machines?: readonly string[];
};

export type Entry = {
    readonly name: string;
    readonly document: string;
};

// value: the files of a home, each named by a clean path below it, never absolute and never climbing: what is outside
// the home is never reached, and no link is followed on the way.
export type Home = {
    // invariant: whether a folder is there; a link at it or on its way is refused, never a folder, and a file there is
    // none.
    readonly holds: (context: Context, folder: string) => Promise<boolean>;
    // invariant: a folder is made with every folder on its way that is not there; one there is kept as it is.
    readonly make: (context: Context, folder: string) => Promise<void>;
    // invariant: the folder goes with everything under it, or nothing goes, and a failure midway leaves nothing at its
    // name; a link under it goes as a name and what it names is never reached, and a folder on another disk or a file
    // of another account under it refuses it before anything goes. With an identity, a folder of another one is refused
    // and kept.
    readonly erase: (context: Context, folder: string, identity?: string) => Promise<void>;
    // invariant: what tells the folder at a name from any other put there since, or from the one of a machine made
    // again, and never what it holds; empty when no folder is there. A link at it or on its way is refused. It is not
    // sure where the disk does not say when the folder was made, since a number is given again once its folder went.
    // A disk that answers to the name but spells it otherwise, by letter case or by form, holds no folder of that name:
    // `spelled` is then the name it has, by its path from the home.
    readonly identity: (
        context: Context,
        folder: string,
    ) => Promise<{ readonly is: string; readonly spelled?: string; readonly sure: boolean }>;
    // invariant: no file is lost: each is copied, held to the sum of its source, and landed at to where nothing is, in
    // one rename; only then the source goes, a file changed since kept. Until it lands, an interruption included, the
    // source is whole. A link or a file of a second name under from refuses it before anything is copied.
    readonly move: (context: Context, from: string, to: string) => Promise<void>;
    // invariant: the bytes of a plain file below the home, read with no program run, and false when nothing has that
    // name; a link on its way, a file of a second name and a file past 64 KiB are refused.
    readonly read: (context: Context, file: string) => Promise<readonly [Uint8Array, boolean]>;
    // invariant: the clean path below the home of a whole path a tool's settings name, so an extension moves to where
    // a tool keeps its files and never names that place itself; the home itself, a path outside it, and one that is
    // not whole and clean are none, and one in a folder another program keeps in the home is refused. `make`, `erase`
    // and `move` refuse it too, so nothing of another program's folder changes.
    readonly within: (context: Context, path: string) => Promise<readonly [string, boolean]>;
    // value: the images fetched for the machines that no image uses any more, on This Mac alone, whose engine keeps
    // them; none elsewhere.
    // invariant: `free` takes, of the sources named, the ones Spwn is proved to have fetched, each read again right
    // before it goes, and answers the ones that went; one whose owner cannot be told, or whose disk a machine may
    // share, is listed, never freed. `all` names every image fetched, used or not, with the megabytes its disk takes.
    readonly fetched?: {
        readonly all: (context: Context) => Promise<readonly Pick<Fetched, 'source' | 'taken'>[]>;
        readonly free: (context: Context, sources: readonly string[]) => Promise<readonly string[]>;
        readonly list: (context: Context) => Promise<readonly Fetched[]>;
    };
};

// value: a plan of admin steps an extension declares, as the manifest of a plugin says `sudo: true`: the steps that
// set what it needs, and the steps that take them back. The extension never holds nor runs one of them: it names the
// plan through its handle, and the engine alone runs its steps, through the one port of root. Each step claims root
// and runs a program by its bare name, never one that reaches root by itself.
export type AdminPlan = {
    // invariant: lowercase words joined by `-`, once in the extension.
    readonly name: string;
    // invariant: one step at least, run in order once the plan is authorized.
    readonly does: readonly Step[];
    // value: the steps that take back what `does` set, run as the plan ends once its steps ran; none takes nothing
    // back.
    readonly undo?: readonly Step[];
};

// value: a plan the engine was authorized to run as root, which it holds for the extension until its end.
export type Rooted = {
    // invariant: the engine runs the plan's steps as root, in order, once: a step that could not run, or answered a
    // status other than 0, stops the plan and rejects.
    readonly run: (context: Context) => Promise<void>;
    // invariant: once the steps were run, whatever they answered, the engine runs the steps that take them back, then
    // gives the authorization back; once ended, nothing runs as root by it, and ending it again does nothing.
    readonly end: (context: Context) => Promise<void>;
};

// value: what a machine is to the engine: `host`, the Mac the engine runs on, or `guest`, a machine the engine runs on
// its hypervisor.
export type Role = 'guest' | 'host';

// value: what a machine says it is, read by the engine once per start of the machine: its role; its system, the
// kernel's name lowercased, Darwin said `macos`; the distribution it says it is, `macos` on a Mac and empty when it
// says none; the distributions it says it is like, in its order; its version; and its architecture.
export type Traits = {
    readonly role: Role;
    readonly system: string;
    readonly distro: string;
    readonly like: readonly string[];
    readonly version: string;
    readonly arch: string;
};

// value: how the engine keeps a machine running, as it last saw it: whether it runs; the last thing its owner asked of
// it, that it run or be stopped, empty where neither was asked since Spwn keeps that word; whether this extension is
// on for it and a person said yes to keep that machine, which alone has it kept, never a switch or the line of a file
// by itself; and while it is down, when it is tried next, in ISO 8601, UTC, and why it is not up, each empty when
// there is none.
export type Upheld = {
    readonly asked: boolean;
    readonly next: string;
    readonly runs: boolean;
    readonly why: string;
    readonly word: '' | 'running' | 'stopped';
};

// value: the machine a handler is called for, and the only way an extension reaches one.
export type Machine = {
    readonly name: () => string;
    // invariant: what the machine said it is when the engine last read it, the same facts the engine resolves the
    // extension's adapters with; a machine never read says its role and the system its record holds.
    readonly facts: () => Traits;
    // invariant: a command that ran and failed is an answer, with its exit status; a rejection is a command that
    // could not run.
    readonly run: (context: Context, ...command: readonly string[]) => Promise<Ran>;
    // invariant: a command handed an input reads it on its standard input, whole and then ended, and nothing says it:
    // no word of a command, no answer, no failure and no journal. A machine that cannot hand it over refuses the
    // command, which then never runs with the input given in another way.
    readonly runGiven: (
        context: Context,
        input: Secret,
        ...command: readonly string[]
    ) => Promise<Ran>;
    // invariant: the word the engine names an input by in what a person is shown: the same for the same bytes, and no
    // help to guess them, as it is taken with a key the engine drew and keeps nowhere, which ends with it.
    readonly mark: (input: Secret) => string;
    // invariant: the entries of a kind this extension declares, the project's own before the ones it ships.
    readonly entries: (context: Context, kind: string) => Promise<readonly Entry[]>;
    // invariant: the values of the section this extension declares, and of no other.
    readonly configuration: () => Values;
    // invariant: a document is added last to a history this extension declares, for this machine alone; past what
    // the history keeps, the oldest is forgotten.
    readonly remember: (context: Context, history: string, document: string) => Promise<void>;
    // invariant: the documents of a history this extension declares, for this machine, the oldest first.
    readonly history: (context: Context, history: string) => Promise<readonly string[]>;
    // invariant: whether this extension is on for this machine, read in one order: the line the file the machine
    // follows writes for it, then the switch its owner turned, then its default: on, or off for an extension marked
    // `opt`.
    readonly turnedOn: (context: Context) => Promise<boolean>;
    // invariant: the switch of this extension for this machine is turned, one record of the engine's memory, and
    // nothing the extension holds is reached. When the file the machine follows names the extension under
    // `extensions:`, the file wins: nothing is written, and the file's name is answered, for the extension to refuse
    // in its own words.
    readonly turn: (context: Context, on: boolean) => Promise<string>;
    // invariant: the name of the file the machine follows, when that file names this extension under `extensions:`, so
    // it decides and `turn` would write nothing; empty when none does. It is read, and nothing is written.
    readonly fileNaming: (context: Context) => Promise<string>;
    // invariant: whether the owner turned this extension's switch for this very machine, whose record then stands over a
    // choice made for every machine; one that cannot be read was made. Where it is not, an extension that is on is on by
    // a wider choice or its default, and `turn` would write the machine its own record. It is read, and nothing is written.
    readonly turnedHere: (context: Context) => Promise<boolean>;
    // invariant: how the engine keeps the machine running, to an extension that declares the grant `keep-running`. With
    // `keep` true, which an extension passes only after its question was answered, the yes of a person is kept for this
    // machine, and one that runs is said wanted running, as its owner's own start says it; one that is stopped is left
    // so. With `keep` false the yes is taken back. Nothing is started here, and This Mac is never kept.
    readonly upheld: (context: Context, keep?: boolean) => Promise<Upheld>;
    // invariant: the Mac the engine runs on, to a machine that is a guest of it: a handle of the same extension, held to
    // the same grants, that ends with this one. None on a machine that is no guest.
    readonly mac?: (context: Context) => Promise<Machine>;
    // invariant: the process the engine runs as when it runs on this machine, which a program run here may watch so
    // that it ends with the engine however the engine ends; 0 on a machine the engine does not run on.
    readonly engine: () => number;
    // value: the moment the engine's one clock says, as an answer writes it (ISO 8601, UTC), which dates a reading the
    // extension answers. An extension reads no clock of its own.
    readonly now: () => string;
    // invariant: whether the machine is a virtual machine a Mac runs, which sleeps and wakes with that Mac: every
    // machine of the fleet but `This Mac`, the computer the engine runs on.
    readonly guest: () => boolean;
    // invariant: whether the machine is stopped now, as what runs it says and never by a command run there, so a figure
    // of when it ran is not said of now. A state that could not be read is not said stopped; This Mac has none.
    readonly stopped?: (context: Context) => Promise<boolean>;
    // invariant: the address This Mac reaches a machine of its fleet at, by its name, as the hypervisor says it on the
    // Mac and never as the machine says it: on the network when it runs there, else behind the Mac. A machine that
    // runs nowhere, is gone, or is This Mac has none, and is answered empty.
    readonly address: (context: Context, machine: string) => Promise<string>;
    // invariant: the files of the machine's home, through the one door of the files of a computer, to an extension
    // that declares the grant `host-files`: This Mac's through the door of its files, a virtual machine's through its
    // own commands, run as its user in its home alone, which hold to what `Home` says; every other machine refuses.
    readonly home: (context: Context) => Promise<Home>;
    // invariant: the plan of that name the extension declares in `admin`, its steps and the steps that take them back
    // all named before any runs: the engine asks the one port of root once for them all. A refusal rejects, and
    // nothing ran as root.
    readonly root: (context: Context, plan: string) => Promise<Rooted>;
    // invariant: the plain file name, right under a folder of the home this extension names in `home`, read through
    // the one door of files: no link is followed on its way, a file of a second name is refused, and a file not there
    // is refused. A machine whose files the engine holds no door to refuses.
    readonly read: (context: Context, folder: string, name: string) => Promise<Uint8Array>;
    // invariant: the plain file name, right under a folder of the home this extension names in `home`, removed
    // through the one door of files, as it was read just before: no link is followed on its way, nothing but a plain
    // file of one name is removed, and a file not there is refused, never a removal.
    readonly remove: (context: Context, folder: string, name: string) => Promise<void>;
    // invariant: whether a program is at an absolute path of the machine, its links followed, read through the one
    // door and never run. A machine whose files the engine holds no door to refuses.
    readonly installed: (context: Context, path: string) => Promise<boolean>;
    // invariant: what `installed` answers of each of those paths, asked together in as few commands as the machine
    // needs; a path it refuses is left out, never said not installed.
    readonly installedEach: (
        context: Context,
        paths: readonly string[],
    ) => Promise<ReadonlyMap<string, boolean>>;
    // invariant: what `read` answers of each of those names, right under one folder, asked together in as few commands
    // as the machine needs; a file it refuses, one that is not there among them, is left out.
    readonly readEach: (
        context: Context,
        folder: string,
        names: readonly string[],
    ) => Promise<ReadonlyMap<string, Uint8Array>>;
};
