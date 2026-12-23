import type { Ran } from '../../../extension/machine.ts';
import type { Step } from '../../../kernel/step/step.ts';

// value: what a manager can do, which the resolution and the plan read: whether it installs a version it is asked
// for, the version its archive names now, or only its latest; whether one step takes several names; whether its
// install runs as root; and whether it can say a newer version exists.
export type Can = {
    readonly versions: 'exact' | 'latest' | 'names';
    readonly batch: boolean;
    readonly root: 'install' | 'never';
    readonly behind: boolean;
};

// value: the systems a manager runs on, by the system and, on Linux, the family it needs.
export type Runs = {
    readonly os: readonly ('linux' | 'macos')[];
    readonly family?: 'debian' | undefined;
};

// value: how a manager is asked, as the user, whether it holds exactly one package of a name: the words it runs,
// given the options that say which lists it reads, and how its answer reads as the version it holds that very name
// at, or none; for one asked over the network by Spwn, why it could not be heard (`unheard`), which is not the same
// as holding nothing; for a manager that may reach root by itself, whether that answer says the package would
// (`climbs`); and, for a manager that takes several names (`newest`), what it would have answered of each asked alone,
// read from one answer of them all (`apart`), a name it answers otherwise, or not at all, left out.
export type Asking = {
    readonly asks: (name: string, options: readonly string[]) => readonly string[];
    readonly holds: (name: string, output: string) => string;
    readonly unheard?: ((name: string, ran: Ran) => string | undefined) | undefined;
    readonly climbs?: ((output: string) => boolean) | undefined;
    readonly apart?:
        | ((names: readonly string[], output: string) => ReadonlyMap<string, string>)
        | undefined;
};

// value: how a manager is asked, as the user and in one read, the version it holds each of several names at now: the
// words it runs, given the names and the options that say which lists it reads, and how its answer reads as the
// version of each name it answers exactly, by that very name; a name it answers otherwise, or not at all, is left out.
export type Newest = {
    readonly asks: (names: readonly string[], options: readonly string[]) => readonly string[];
    readonly holds: (names: readonly string[], output: string) => ReadonlyMap<string, string>;
};

// value: how a manager that lists its own globals says what it holds, asked as the user: the words it runs, the
// names its answer lists, and, for a manager that lists a name otherwise than an item may write it, how it compares
// two names (`normal`), as uv lists `my_tool` as `my-tool`, and the names it holds a part of and does not list (`broken`); why
// nothing may be asked of it now, when its own files do not agree (`refuses`); and, for a manager that lists each version it holds, whether
// one it lists meets a name pinned to a version (`meets`); and, for a manager whose own files pin what it runs, the names
// another of its files pins, the owner's own, whose pin wins over Spwn's (`theirs`), and whether it holds that very
// version of a name, whoever asked for it (`there`).
export type Globals = {
    readonly asks: readonly string[];
    readonly names: (output: string) => readonly string[];
    readonly normal?: ((name: string) => string) | undefined;
    readonly broken?: ((output: string) => readonly string[]) | undefined;
    readonly refuses?: ((output: string) => string | undefined) | undefined;
    readonly meets?: ((listed: string, name: string) => boolean) | undefined;
    readonly there?: ((output: string, name: string, version: string) => boolean) | undefined;
    readonly theirs?: ((output: string) => readonly Pinned[]) | undefined;
};

// value: the words that look for the files a removal of some packages leaves, and the commands they name.
type Leaving = {
    readonly asks: (pkgs: readonly string[]) => readonly string[];
    readonly names: (output: string) => readonly string[];
};

// value: how the commands of a manager whose own folder is on no PATH are found: by a link to each in `~/.local/bin`,
// which its steps put and take back. Asked as the user, before a plan and changing nothing, of the packages Spwn holds
// by it and of the commands the plugins it installs give: which packages have a command with no link (`missing`), and
// which commands are there already as another file (`taken`); and the step that puts the links of one package (`put`).
// `left` asks, before some packages go, which of their commands are there as a file Spwn did not place, or one changed
// since, which a removal leaves.
export type Links = {
    readonly asks: (held: readonly string[], coming: readonly string[]) => readonly string[];
    readonly missing: (output: string, pkg: string) => boolean;
    readonly taken: (output: string, command: string) => boolean;
    readonly put: (pkg: string, plugin: string) => Step;
    readonly left?: Leaving | undefined;
};

// value: how a manager that links the commands of its packages in one folder is asked, as the user, before a package
// goes in: the commands a version of it brings (`brings`, none when its answer does not say them), and which of them are
// there already as something else (`there`, whose answer `taken` reads), the folder when the manager cannot write there
// (`closed`), and whether one of them would have no file where a shell looks, since nothing can be written there
// (`unlinked`).
export type Commands = {
    readonly asks: (name: string, version: string) => readonly string[];
    readonly brings: (name: string, output: string) => readonly string[] | undefined;
    readonly there: (name: string, commands: readonly string[]) => readonly string[];
    readonly taken: (output: string) => readonly string[];
    readonly closed: (output: string) => string | undefined;
    readonly unlinked: (output: string) => boolean;
};

// value: a package a step replaces besides the one it names, with the version there and the one that comes.
export type Moved = { readonly name: string; readonly from: string; readonly to: string };

// value: how a manager says, asked as the user and changing nothing, what an install or an update of some names would
// replace: the words it runs, given the options that say which lists it reads, and the packages its answer lists. An
// answer that would remove a package is none, and the packages it would remove are named (`removes`).
export type Dry = {
    readonly asks: (
        asked: readonly { readonly name: string; readonly version: string }[],
        given: { readonly options: readonly string[]; readonly update: boolean },
    ) => readonly string[];
    readonly moves: (output: string) => readonly Moved[] | undefined;
    readonly removes?: ((output: string) => readonly string[]) | undefined;
    // value: the names asked whose install brings a Node of the manager's own, as its answer lists what each needs.
    readonly node?: ((output: string) => readonly string[]) | undefined;
};

// value: a name a file of a manager other than Spwn's own pins, the version it asks, and that file.
export type Pinned = {
    readonly name: string;
    readonly version: string;
    readonly file: string;
};

// value: one package a manager holds that its owner asked it for, as its own list names it, and the version it holds it
// at when that list says one.
export type Dumped = {
    readonly name: string;
    readonly version?: string | undefined;
};

// value: how a manager says what a machine holds that its owner asked it for, never what those pulled in, asked as the
// user for the import (ADR-036): the words it runs, which read and write nothing, and the packages its answer lists.
export type Dump = {
    readonly asks: readonly string[];
    readonly holds: (output: string) => readonly Dumped[];
};

// value: how a manager that installs only what an account owns says that no account is signed in, asked as the user:
// the words it runs, and whether its answer says it is signed out (`out`); and whether a step of it that failed says
// so (`refused`), for a manager whose question cannot answer on every system. It signs into nothing itself.
export type Account = {
    readonly asks: readonly string[];
    readonly out: (output: string) => boolean;
    readonly refused: (output: string) => boolean;
};

// value: one package a step asks of a manager: its name, the version the manager answered, the plugin it is for, and,
// for a manager whose steps run as root by the program found for them (`found`), that program's absolute path.
export type Exact = {
    readonly pkg: string;
    readonly version: string;
    readonly plugin: string;
    readonly program?: string | undefined;
};

// value: a manager, first-party and compiled in, one module per manager listed in one registry (ADR-022). It names
// itself (`key`, the key of `install:`), says how a sentence names it and one of its packages, where it runs, its rank
// among the managers no file orders, whether it is the home manager of a system, which may be installed with no file
// naming it, what it can do, the folders its steps write, and whether it keeps an install record or answers what it
// holds itself, whether an account must be signed in for it to install (`account`), and, for a key that is one of several of one manager, the word that manager is named by (`answers`):
// a cask answers to `brew`, so a policy or a command line that names `brew` names Homebrew whole; and whether every
// system it runs on holds it (`always`), as a script's shell and macOS's `installer` are, so it is never looked for and
// never brought. Its reads are words
// a machine runs as the user (`detect`, `exact`, `newest`, `dump`, and `found`, which prints the absolute path of the
// program its admin steps run, so a plan names that very program and root never looks for it); its steps are built pure from what those reads answered, so the
// digest of a plan is stable, and it never runs a write itself.
export type Provider = {
    readonly key: string;
    readonly answers?: string | undefined;
    readonly says: string;
    readonly one: string;
    readonly runs: Runs;
    readonly rank: number;
    readonly home?: 'linux' | 'macos' | undefined;
    readonly always?: true | undefined;
    readonly can: Can;
    readonly records: boolean;
    readonly writes: readonly string[];
    readonly detect: readonly string[];
    readonly exact?: Asking | undefined;
    readonly newest?: Newest | undefined;
    readonly found?: readonly string[] | undefined;
    readonly globals?: Globals | undefined;
    readonly commands?: Commands | undefined;
    readonly links?: Links | undefined;
    // value: the commands an install that failed says are there already, none when it says none.
    readonly taken?: ((said: string) => string | undefined) | undefined;
    readonly dry?: Dry | undefined;
    readonly dump?: Dump | undefined;
    readonly account?: Account | undefined;
    readonly install?: ((asked: Exact) => Step) | undefined;
    readonly later?: ((pkg: string, plugin: string, checked: string) => Step) | undefined;
    readonly update?: ((asked: Exact) => Step) | undefined;
    // value: the steps that take packages back, given the ones the manager takes with them (`along`), which they name.
    readonly remove?:
        | ((pkgs: readonly string[], plugin: string, along?: readonly string[]) => readonly Step[])
        | undefined;
    // value: the step that takes a name out of Spwn's own file of the manager and leaves its copy on the machine.
    readonly release?: ((pkg: string, plugin: string) => Step) | undefined;
};
