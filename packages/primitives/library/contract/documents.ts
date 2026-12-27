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
};

const tags = wire.list(wire.text());
const named = wire.map(wire.text());

export const file = wire.document('File', {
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
});

export type Kind = { readonly files: readonly File[]; readonly kind: string };

export const kind = wire.document('Kind', { kind: wire.text(), files: wire.list(file) });

// value: one source: its kinds, or, for a shared source that cannot be read, none and why.
export type Source = {
    readonly kinds: readonly Kind[];
    readonly source: string;
    readonly unread?: string;
};

export const source = wire.document('Source', {
    source: wire.text(),
    kinds: wire.list(kind),
    unread: wire.sometimes(wire.text()),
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
    readonly text: string;
    readonly unread?: readonly string[];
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
    unread: wire.sometimes(names),
    text: wire.text(),
    start: wire.sometimes(start),
    skills: wire.sometimes(wire.list(skill)),
});

// value: a file of yours the Library wrote, and where; nothing points at it until you write its name.
export type Made = { readonly name: string; readonly path: string };

export const made = wire.document('Made', { name: wire.text(), path: wire.text() });

// value: what a check read: how many files, each one judged whole.
export type Validated = { readonly checked: number };

export const validated = wire.document('Validated', { checked: wire.integer() });

// value: what a clone's answer says of the files of its work tree that differ from its HEAD: they are never read, and
// never counted, since counting them would run what the clone's own configuration names.
export const notCounted = 'not counted';

// value: a shared source this Mac follows: its name, its address, the folder of the repository its files are under,
// and the commit its copy stands at; for a clone the owner keeps, its path, whether its HEAD has moved from that
// commit, and that the files of its work tree that differ are not counted; or, for a clone that could not be read, the
// code of the failure that a read of it is refused with, in place of the two.
export type Followed = {
    readonly clone?: string;
    readonly commit: string;
    readonly dirty?: string;
    readonly fault?: string;
    readonly folder: string;
    readonly moved?: boolean;
    readonly name: string;
    readonly url: string;
};

export const followed = wire.document('Followed', {
    name: wire.text(),
    url: wire.text(),
    folder: wire.text(),
    commit: wire.text(),
    clone: wire.sometimes(wire.text()),
    moved: wire.sometimes(wire.bool()),
    dirty: wire.sometimes(wire.text()),
    fault: wire.sometimes(wire.text()),
});

export type Sources = { readonly sources: readonly Followed[] };

export const sources = wire.document('Sources', { sources: wire.list(followed) });

// value: a source no longer followed, and the files of yours that still name one of its files; nothing is deleted.
export type Removed = { readonly name: string; readonly pointed: readonly string[] };

export const removed = wire.document('Removed', {
    name: wire.text(),
    pointed: wire.list(wire.text()),
});

// value: what a source moved by, file by file, from the commit its copy stood at to the one it stands at now; a
// clone's move also says that the files of its work tree that differ from that HEAD are not counted.
export type Moved = {
    readonly changed: readonly string[];
    readonly dirty?: string;
    readonly from: string;
    readonly name: string;
    readonly to: string;
};

export const moved = wire.document('Moved', {
    name: wire.text(),
    from: wire.text(),
    to: wire.text(),
    changed: wire.list(wire.text()),
    dirty: wire.sometimes(wire.text()),
});

export type Updated = { readonly sources: readonly Moved[] };

export const updated = wire.document('Updated', { sources: wire.list(moved) });
