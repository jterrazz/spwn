import { wire } from '../../../kernel/schema/schema.ts';

// value: the machine that made this one, left out for one the owner made: its creation and its id, which never change,
// and the name it had as it made it. `gone` says no machine of that creation is there any more, so one that has its id
// now is another: without it, the maker is the machine of that id, whatever its name is now.
export type Maker = {
    readonly creation: string;
    readonly gone?: boolean;
    readonly id: string;
    readonly name: string;
};

const maker = wire.document('Maker', {
    creation: wire.text(),
    id: wire.text(),
    name: wire.text(),
    gone: wire.sometimes(wire.bool()),
});

// value: a machine as every reader sees it: its id, which every program knows it by and which never changes, its name,
// as the owner typed it, its state, the size of its disk in gigabytes, left out when the host said none, whether it is
// a throwaway, left out for a machine that is kept, its kind, left out for a machine of the fleet and `this-mac` for
// the Mac the engine runs on, the system it runs, `linux` or `macos`, left out while nothing here knows it, and the
// title a face shows it by, the name the first run gave This Mac, left out for every other machine and before one was
// given. A create and a start say in note what its owner should know of the machine, left out when there is nothing. A
// machine that makes one from a Machinefile reads in `waits` the keys of that file that nothing applied, which wait for
// the owner.
export type Machine = {
    readonly disk?: number;
    readonly ephemeral?: boolean;
    readonly id: string;
    readonly kind?: string;
    readonly maker?: Maker;
    readonly name: string;
    readonly note?: string;
    readonly state: string;
    readonly system?: string;
    readonly title?: string;
    readonly waits?: readonly string[];
};

const words = wire.list(wire.text());

export const machine = wire.document('Machine', {
    id: wire.text(),
    name: wire.text(),
    state: wire.text(),
    disk: wire.sometimes(wire.integer()),
    ephemeral: wire.sometimes(wire.bool()),
    kind: wire.sometimes(wire.text()),
    system: wire.sometimes(wire.text()),
    title: wire.sometimes(wire.text()),
    note: wire.sometimes(wire.text()),
    maker: wire.sometimes(maker),
    waits: wire.sometimes(words),
});

// value: what a cleanup did: the throwaways it deleted, and the ones it left because they run.
export type Space = {
    readonly device: string;
    readonly before: number;
    readonly after: number;
    readonly change: number;
};
const space = wire.document('Space', {
    device: wire.text(),
    before: wire.integer(),
    after: wire.integer(),
    change: wire.integer(),
});

// value: a throwaway that stays, by its id, and why in a sentence.
export type Left = { readonly machine: string; readonly why: string };

export type Cleaned = {
    // value: the throwaways that stay because their guest is not proved to be the one Spwn made. A delete of one asks its
    // name when nothing can tell, and refuses when the guest is known to be another.
    readonly left?: readonly Left[];
    readonly space?: readonly Space[];
    readonly deleted: readonly string[];
    readonly running: readonly string[];
};

const ids = wire.list(wire.text());

const left = wire.document('LeftMachine', { machine: wire.text(), why: wire.text() });
const lefts = wire.list(left);

export const cleaned = wire.document('Cleaned', {
    deleted: ids,
    running: ids,
    left: wire.sometimes(lefts),
    space: wire.sometimes(wire.list(space)),
});

export type Fleet = { readonly machines: readonly Machine[] };

export const fleet = wire.document('Fleet', { machines: wire.list(machine) });

export type Deleted = {
    readonly id: string;
    readonly name: string;
    // value: said when no guest was found to delete, only what Spwn kept of it.
    readonly note?: string;
};

export const deleted = wire.document('Deleted', {
    id: wire.text(),
    name: wire.text(),
    note: wire.sometimes(wire.text()),
});

// value: one page of a machine, as a face draws it: every field is an open string or number, given by whoever adds the
// page, and this contract names none of them. A page that says no code has a body of blocks; a face draws its icon
// beside it in the tree, and lists it at its order.
export type Page = {
    readonly call: string;
    readonly code?: string;
    readonly icon: string;
    readonly id: string;
    readonly order: number;
    readonly pattern: string;
    readonly title: string;
};

const page = wire.document('Page', {
    id: wire.text(),
    title: wire.text(),
    icon: wire.text(),
    order: wire.integer(),
    pattern: wire.text(),
    call: wire.text(),
    code: wire.sometimes(wire.text()),
});

// value: a machine shown: its id, its name and state, the processors and the memory in megabytes what runs it holds
// now, each left out when it says none or could not be read, and its pages.
export type Leftover = {
    readonly origin: string;
    readonly disk: number;
    readonly creation: string;
};
const leftover = wire.document('LeftoverDisk', {
    origin: wire.text(),
    disk: wire.integer(),
    creation: wire.text(),
});
// value: whose the guest of a machine is, as its delete judges it: proved to be the one Spwn made; not proved, as one
// made before identities were kept; not read this time, though an identity is kept; or known to be another. A hint for
// a face that opens a question: the delete proves again.
const standings = ['proved', 'unproved', 'unread', 'other'] as const;
export type Standing = (typeof standings)[number];
export type Detail = {
    readonly leftover?: Leftover;
    readonly cpus?: number;
    // value: why the door of a running machine to this Spwn is shut; left out when it is open.
    readonly door?: string;
    readonly id: string;
    readonly maker?: Maker;
    readonly memory?: number;
    readonly name: string;
    readonly pages: readonly Page[];
    // value: left out for a machine with no guest to prove, and by a host that proves none.
    readonly proof?: Standing;
    // value: the mark of the doubt about its guest, unproved or unread, the one a delete's refusal carries: sent back as
    // `seen` with its name typed, it deletes that very guest alone.
    readonly doubt?: string;
    // value: the mark of this very machine under this name: sent back with a word typed, it refuses one renamed or made
    // again since. Left out for a machine whose make no record dates.
    readonly seen?: string;
    // value: what its owner lets it ask of Spwn beyond looking, left out when it only looks; `unknown` when that cannot be
    // told, and then it only looks.
    readonly scope?: (typeof held)[number];
    // value: whether no machine may delete it, only the owner; left out when none is.
    readonly protected?: boolean;
    readonly state: string;
};

const held = ['machines:use', 'machines:manage', 'unknown'] as const;

export const detail = wire.document('Detail', {
    leftover: wire.sometimes(leftover),
    id: wire.text(),
    name: wire.text(),
    state: wire.text(),
    cpus: wire.sometimes(wire.integer()),
    memory: wire.sometimes(wire.integer()),
    door: wire.sometimes(wire.text()),
    seen: wire.sometimes(wire.text()),
    proof: wire.sometimes(wire.words(...standings)),
    doubt: wire.sometimes(wire.text()),
    scope: wire.sometimes(wire.words(...held)),
    protected: wire.sometimes(wire.bool()),
    maker: wire.sometimes(maker),
    pages: wire.list(page),
});

// value: what a command answered on a machine: not a call, since only the core runs one, for the part it hosts;
// its bytes come beside its output when they are not the text that says.
export type Ran = {
    readonly bytes?: Uint8Array;
    readonly errors?: string;
    readonly exit: number;
    readonly output: string;
};

// value: what a machine's last run wrote on its console, then what ran it said of that run, each line screened: a
// secret of a shape the program knows reads as its marker.
export type Console = {
    readonly id: string;
    readonly lines: readonly string[];
    readonly name: string;
};

export const screened = wire.document('Console', {
    id: wire.text(),
    name: wire.text(),
    lines: wire.list(wire.text()),
});

// value: what a copy did: the file read, where it landed, how many bytes it holds, and what the person has to know of
// it beside: a sum no machine could make, or what an earlier copy cut there left.
export type Copied = {
    readonly bytes: number;
    readonly destination: string;
    readonly note?: string;
    readonly source: string;
};

export const copied = wire.document('Copied', {
    source: wire.text(),
    destination: wire.text(),
    bytes: wire.integer(),
    note: wire.sometimes(wire.text()),
});

// value: the guest's own program as a keep left it in a machine: the machine, the version of this build, and whether
// it was written there or found already answering that version. `full` is said when the disk of the machine had no room
// for it, so nothing there changed: whether the program there before still answers.
export type Program = {
    readonly full?: 'answers' | 'silent';
    readonly machine: string;
    readonly version: string;
    readonly written: boolean;
};

// value: how the owner's ssh reaches a machine of this Mac: its name, the host it is written as in Spwn's own ssh
// configuration, that file, and the address of the machine now, which `internal pipe` carries a session to. A machine
// that asks is told the host key pinned for it in place of those two, since it reaches it through the door alone.
export type Reached = {
    readonly address: string;
    readonly config: string;
    readonly hostKey?: string | undefined;
    readonly machine: string;
};

export const reached = wire.document('Reached', {
    machine: wire.text(),
    address: wire.text(),
    config: wire.text(),
    hostKey: wire.sometimes(wire.text()),
});
