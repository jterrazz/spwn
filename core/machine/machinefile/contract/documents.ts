import { wire } from '../../../kernel/schema/schema.ts';
import { row as line, verdict as verdictDocument } from '../../overview/contract/rows.ts';
import type { Row as Line, Verdict } from '../../overview/contract/rows.ts';

// value: one thing a plan would do: the key that asked for it, the words a person approves, the command, and whether
// it is an admin step, which runs as root, and whether it takes back what Spwn installed under its key that the file no
// longer lists.
export type Step = {
    readonly key: string;
    readonly does: string;
    readonly run: string;
    readonly root?: boolean;
    readonly removes?: boolean;
};

export const step = wire.document('Step', {
    key: wire.text(),
    does: wire.text(),
    run: wire.text(),
    root: wire.sometimes(wire.bool()),
    removes: wire.sometimes(wire.bool()),
});

// value: what would bring a machine to its file, and the digest that names this plan alone: an apply handed it runs
// only this plan. A plan of another part of the machine's life than apply names it (`phase`), as the apply of it must.
// What a key's plan says with no step, each sentence by its key, is shown beside it (`notices`) and never digested.
export type Plan = {
    readonly machine: string;
    readonly file: string;
    readonly steps: readonly Step[];
    readonly digest: string;
    readonly phase?: string;
    readonly notices?: readonly Notice[];
};

// value: one thing a key's plan says with no step: the key, and the sentence.
export type Notice = { readonly key: string; readonly says: string };

export const notice = wire.document('PlanNotice', { key: wire.text(), says: wire.text() });

export const plan = wire.document('Plan', {
    machine: wire.text(),
    file: wire.text(),
    steps: wire.list(step),
    digest: wire.text(),
    phase: wire.sometimes(wire.text()),
    notices: wire.sometimes(wire.list(notice)),
});

// value: what a chain of files gives one key, as JSON, and the file that gives it: the one named, or one it extends.
// value: a key as a chain gives it: its document, the nearest file that wrote it, and, for a key read by its leaves, the
// file each leaf was given by.
export type Given = {
    readonly document: string;
    readonly file: string;
    readonly leaves?: ReadonlyMap<string, string>;
};

export type Done = { readonly key: string; readonly does: string; readonly output: string };

const done = wire.document('MachinefileDone', {
    key: wire.text(),
    does: wire.text(),
    output: wire.text(),
});

// value: what an apply ran, and the digest of the plan it ran, the one `machinefile plan` answered for the same file
// and the same machine.
export type Applied = {
    readonly machine: string;
    readonly file: string;
    readonly steps: readonly Done[];
    readonly notices?: readonly Notice[];
    readonly digest: string;
};

export const applied = wire.document('Applied', {
    machine: wire.text(),
    file: wire.text(),
    steps: wire.list(done),
    notices: wire.sometimes(wire.list(notice)),
    digest: wire.text(),
});

// value: where a Machinefile is read from: the folder of the project, for a path and for a bare name of the owner's
// Library, which is that folder too; a file of a shared source says its source, `@<source>`.
export const project = 'project';

// value: a Machinefile a machine reads: its path, its source, the hour of its nightly update, and whether the machine
// matches it, its plan holding no step; a file whose plan is refused does not match, and says why. What the last night
// left for a person, behind and needing you by day, is said by its key (`left`). Where the program reads the rows of a
// machine, it carries them and their verdict, as the overview judges them: one row per app and per check, and the
// count of those that differ.
export type Listed = {
    readonly file: string;
    readonly source: string;
    readonly nightly?: string;
    readonly matches: boolean;
    readonly refused?: string;
    readonly left?: readonly Notice[];
    readonly verdict?: Verdict;
    readonly rows?: readonly Line[];
};

const listed = wire.document('Listed', {
    file: wire.text(),
    source: wire.text(),
    nightly: wire.sometimes(wire.text()),
    matches: wire.bool(),
    refused: wire.sometimes(wire.text()),
    left: wire.sometimes(wire.list(notice)),
    verdict: wire.sometimes(verdictDocument),
    rows: wire.sometimes(wire.list(line)),
});

export type Listing = { readonly machine: string; readonly files: readonly Listed[] };

export const listing = wire.document('MachinefileListing', {
    machine: wire.text(),
    files: wire.list(listed),
});

// value: one value a file ends up with, as it is written, and the file it comes from: the one named, or one it extends.
export type Value = { readonly key: string; readonly value: unknown; readonly from: string };

export const value = wire.document('Value', {
    key: wire.text(),
    value: wire.any(),
    from: wire.text(),
});

export type Explained = {
    readonly machine: string;
    readonly file: string;
    readonly values: readonly Value[];
};

export const explained = wire.document('Explained', {
    machine: wire.text(),
    file: wire.text(),
    values: wire.list(value),
});

// value: one thing a file says that Spwn refuses: where, the key or the whole file when empty; what is wrong; and what
// to write instead.
export type Refusal = { readonly place: string; readonly says: string; readonly write: string };

const refusal = wire.document('Refusal', {
    place: wire.text(),
    says: wire.text(),
    write: wire.text(),
});

export type Validated = { readonly file: string; readonly refused: readonly Refusal[] };

const validated = wire.document('Validated', { file: wire.text(), refused: wire.list(refusal) });

// value: every file read with no machine in mind; valid when none of them holds a refusal.
export type Validation = { readonly valid: boolean; readonly files: readonly Validated[] };

export const validation = wire.document('Validation', {
    valid: wire.bool(),
    files: wire.list(validated),
});

// value: the state of a key of the file on a machine, as its plan reads: present when it plans nothing, changed when
// it plans a step.
export const present = 'present';
export const changed = 'changed';

// value: each file a step would write, or why it cannot say them.
export type Writes = {
    readonly does: string;
    readonly files?: readonly string[];
    readonly unknown?: string;
};

const paths = wire.list(wire.text());

const sentences = wire.list(wire.text());

const writes = wire.document('Writes', {
    does: wire.text(),
    files: wire.sometimes(paths),
    unknown: wire.sometimes(wire.text()),
});

// value: where a machine differs from its file under one key, and, asked with --files, each file the steps would
// write, or why a step cannot say them; and what its plan says with no step
// (`notices`), which changes no state.
export type Row = {
    readonly key: string;
    readonly state: string;
    readonly steps?: readonly Step[];
    readonly writes?: readonly Writes[];
    readonly notices?: readonly string[];
};

const row = wire.document('MachinefileRow', {
    key: wire.text(),
    state: wire.text(),
    steps: wire.sometimes(wire.list(step)),
    writes: wire.sometimes(wire.list(writes)),
    notices: wire.sometimes(sentences),
});

export type Diff = {
    readonly machine: string;
    readonly file: string;
    readonly rows: readonly Row[];
};

export const diff = wire.document('Diff', {
    machine: wire.text(),
    file: wire.text(),
    rows: wire.list(row),
});

// value: the file a machine follows now, and the one it followed before; empty for none. Nightly is the hour of its
// nightly update, empty for none.
export type Following = {
    readonly machine: string;
    readonly file: string;
    readonly was: string;
    readonly nightly?: string;
};

export const following = wire.document('Following', {
    machine: wire.text(),
    file: wire.text(),
    was: wire.text(),
    nightly: wire.sometimes(wire.text()),
});

// value: the history the core keeps of the file a machine follows, the last one alone: only that file is applied to
// it. `machinefile follow` writes it, `machinefile unfollow` writes it empty.
export const follows = 'follows';

export type Followed = { readonly file: string; readonly nightly?: string };

export const followed = wire.document('Followed', {
    file: wire.text(),
    nightly: wire.sometimes(wire.text()),
});

// value: the word that lets the night apply a file: the file, and the shared sources its chain read when the word was
// given, each with where it came from. It is a history of its own, which an older engine never reads.
export const shares = 'shares';

export type Share = { readonly file: string; readonly sources: Readonly<Record<string, string>> };

export const share = wire.document('Share', {
    file: wire.text(),
    sources: wire.map(wire.text()),
});

// value: the file a machine was last made to follow by an engine that keeps the word. An association of another file, or
// one with no such mark, was written by an engine from before it.
export const marks = 'marks';

export type Mark = { readonly file: string };

export const mark = wire.document('Mark', { file: wire.text() });

// value: the history of the nightly update, the last night it took: the hour it was set to then, the night, the time
// that hour last came, how many times it was begun while it has not ended (`begun`, none once it ended), and what that
// night left for a person, each sentence by its key (ADR-027: behind, and needs you). The job `nightly` writes it
// begun at each night it takes, before it runs, and again ended once it ran to its end.
export const nights = 'nights';

export type Night = {
    readonly hour: string;
    readonly at: string;
    readonly begun?: number;
    readonly left?: readonly Notice[];
};

export const night = wire.document('Night', {
    hour: wire.text(),
    at: wire.text(),
    begun: wire.sometimes(wire.integer()),
    left: wire.sometimes(wire.list(notice)),
});

// value: the record that bounds a removal: for one file, the document under each key whose steps last all ran on the
// machine. An apply writes it; nothing else does, so it starts empty and what another program installed is never in it.
export const applies = 'applied';

export const record = wire.document('Record', { file: wire.text(), keys: wire.map(wire.any()) });
