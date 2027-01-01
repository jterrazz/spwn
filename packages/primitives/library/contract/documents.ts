import { wire } from '@spwn/core/kernel/schema/schema';

// value: one file of the Library as a tree lists it: its name, which says its source, its one sentence, the name a
// person reads when it has one, and the names a person reads of the checks a plugin ships, by their short names.
export type File = {
    readonly name: string;
    readonly summary: string;
    readonly title?: string;
    readonly checks?: Readonly<Record<string, string>>;
    readonly icon?: string;
    readonly proof?: 'preview' | 'proven';
    readonly sector?: string;
    readonly system?: 'linux' | 'macos';
    readonly tags?: readonly string[];
    readonly accounts?: Readonly<Record<string, string>>;
    // value: what is wrong with the file, each in one sentence; it is listed all the same.
    readonly faults?: readonly string[];
    // value: when the file was last written, as an ISO date.
    readonly written?: string;
};

const tags = wire.list(wire.text());
const named = wire.map(wire.text());
const faults = wire.list(wire.text());

const file = wire.document('File', {
    name: wire.text(),
    summary: wire.text(),
    title: wire.sometimes(wire.text()),
    checks: wire.sometimes(named),
    icon: wire.sometimes(wire.text()),
    proof: wire.sometimes(wire.words('preview', 'proven')),
    sector: wire.sometimes(wire.text()),
    system: wire.sometimes(wire.words('linux', 'macos')),
    tags: wire.sometimes(tags),
    accounts: wire.sometimes(named),
    faults: wire.sometimes(faults),
    written: wire.sometimes(wire.text()),
});

export type Kind = { readonly files: readonly File[]; readonly kind: string };

const kind = wire.document('Kind', { kind: wire.text(), files: wire.list(file) });

// value: one source: its kinds, or, for a shared source that cannot be read, none and why. A folder of this Mac has its
// path, and is `writable` while it is read: Spwn may make a file in it when asked. `faults` is what is wrong beside
// its files, each in one sentence. `expects` is the name its files call a folder of this Mac by, when that one was taken
// and it was opened under the next: what they name there is then read in the other folder.
export type Source = {
    readonly expects?: string;
    readonly faults?: readonly string[];
    readonly kinds: readonly Kind[];
    readonly path?: string;
    readonly source: string;
    readonly unread?: string;
    readonly writable: boolean;
};

export const source = wire.document('Source', {
    source: wire.text(),
    path: wire.sometimes(wire.text()),
    writable: wire.bool(),
    kinds: wire.list(kind),
    unread: wire.sometimes(wire.text()),
    faults: wire.sometimes(faults),
    expects: wire.sometimes(wire.text()),
});

// value: the Library as a tree: each source, each kind, each file; yours first, then what ships, then each shared
// source by its name.
export type Tree = { readonly sources: readonly Source[] };

export const tree = wire.document('Tree', { sources: wire.list(source) });

// value: how a job that ships starts: the accounts its own work waits for, each by its key in the job's `accounts`, and
// what its sample does before any of them is signed in, in one sentence.
export type Start = { readonly sample?: string; readonly waits: readonly string[] };

const start = wire.document('Start', {
    waits: wire.list(wire.text()),
    sample: wire.sometimes(wire.text()),
});

// value: one skill a job puts on its machine: its name, and what it does in one sentence, as the plugin that installs
// it says it.
export type Skill = { readonly name: string; readonly summary: string };

const skill = wire.document('Skill', { name: wire.text(), summary: wire.text() });

// value: one file: where it comes from, what it names, which files of the Library name it, the shared sources that
// cannot be read and so may name it too, and its text as written;
// and, for a job that ships, how it starts and the skills its card shows a person, in the order they are installed.
export type Shown = {
    readonly kind: string;
    readonly name: string;
    readonly names: readonly string[];
    readonly path: string;
    readonly skills?: readonly Skill[];
    readonly source: string;
    readonly start?: Start;
    readonly summary: string;
    // value: the sum of its text, which a change is held to (`library change --seen`).
    readonly sum: string;
    readonly text: string;
    // value: every Machinefile that reaches it, through packs, plugins and parents; itself is not named.
    readonly touches: readonly string[];
    readonly unread?: readonly string[];
    // value: the files nobody can read, and the Machinefiles that build on one: each may reach it too.
    readonly unsure?: readonly string[];
    readonly usedBy: readonly string[];
};

const names = wire.list(wire.text());

export const shown = wire.document('Shown', {
    name: wire.text(),
    source: wire.text(),
    kind: wire.text(),
    path: wire.text(),
    summary: wire.text(),
    names: wire.list(wire.text()),
    usedBy: wire.list(wire.text()),
    touches: wire.list(wire.text()),
    unread: wire.sometimes(names),
    unsure: wire.sometimes(names),
    text: wire.text(),
    sum: wire.text(),
    start: wire.sometimes(start),
    skills: wire.sometimes(wire.list(skill)),
});

// value: a file of yours the Library wrote, and where; nothing points at it until you write its name.
export type Made = { readonly name: string; readonly path: string };

export const made = wire.document('Made', { name: wire.text(), path: wire.text() });

// value: one line a change wrote: what it was and what it is, none of the two for a line added or dropped. Its number is
// the one it has now, or had when it is gone.
export type Line = { readonly is?: string; readonly line: number; readonly was?: string };

const line = wire.document('Line', {
    line: wire.integer(),
    was: wire.sometimes(wire.text()),
    is: wire.sometimes(wire.text()),
});

// value: a file of his changed: its lines, every Machinefile the change touches, and every machine that follows one.
// Nothing is applied to a machine, and `notices` says what the change leaves as it is.
export type Changed = {
    readonly changed: boolean;
    readonly files: readonly string[];
    readonly lines: readonly Line[];
    readonly machines: readonly string[];
    readonly name: string;
    readonly notices?: readonly string[];
    readonly path: string;
};

const texts = wire.list(wire.text());

export const changed = wire.document('Changed', {
    name: wire.text(),
    path: wire.text(),
    changed: wire.bool(),
    lines: wire.list(line),
    files: texts,
    machines: texts,
    notices: wire.sometimes(texts),
});

// value: what a check read: how many files, each one judged whole.
export type Validated = { readonly checked: number };

export const validated = wire.document('Validated', { checked: wire.integer() });

// value: a source as `sources list` says it: a folder of this Mac by its path, or a repository by its address, the
// folder its files are under and the commit its copy stands at; and why it cannot be read, when it cannot.
export type Followed = {
    readonly commit?: string;
    readonly fault?: string;
    readonly folder?: string;
    readonly name: string;
    readonly path?: string;
    readonly url?: string;
};

export const followed = wire.document('Followed', {
    name: wire.text(),
    path: wire.sometimes(wire.text()),
    url: wire.sometimes(wire.text()),
    folder: wire.sometimes(wire.text()),
    commit: wire.sometimes(wire.text()),
    fault: wire.sometimes(wire.text()),
});

export type Sources = { readonly sources: readonly Followed[] };

export const sources = wire.document('Sources', { sources: wire.list(followed) });

// value: a folder opened as a source: the name its files are given, its real path, how many files of the Library it
// holds, what is wrong in it, each in one sentence, and the name its files call it by when that is another.
export type OpenedFolder = {
    readonly expects?: string;
    readonly faults: readonly string[];
    readonly files: number;
    readonly name: string;
    readonly path: string;
};

export const openedFolder = wire.document('OpenedFolder', {
    name: wire.text(),
    path: wire.text(),
    files: wire.integer(),
    faults,
    expects: wire.sometimes(wire.text()),
});

// value: a source no longer followed, the files of yours and of your folders that still name one of its files, and the
// machines that follow one; nothing is deleted.
export type Removed = {
    readonly machines: readonly string[];
    readonly name: string;
    readonly pointed: readonly string[];
};

export const removed = wire.document('Removed', {
    name: wire.text(),
    pointed: wire.list(wire.text()),
    machines: wire.list(wire.text()),
});

// value: what a source moved by, file by file, from the commit its copy stood at to the one it stands at now.
export type Moved = {
    readonly changed: readonly string[];
    readonly from: string;
    readonly name: string;
    readonly to: string;
};

const moved = wire.document('Moved', {
    name: wire.text(),
    from: wire.text(),
    to: wire.text(),
    changed: wire.list(wire.text()),
});

export type Updated = { readonly sources: readonly Moved[] };

export const updated = wire.document('Updated', { sources: wire.list(moved) });
