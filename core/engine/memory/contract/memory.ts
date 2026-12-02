import type { Confirms, Reads } from '../../../kernel/call/call.ts';
import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import type { Row as Kept } from '../../../kernel/record/record.ts';
import { wire } from '../../../kernel/schema/schema.ts';

// value: one document of the memory as it is printed: its store, its key, and its text, written as it was judged.
export type Row = { readonly store: string; readonly key: string; readonly document: string };

// value: the memory as text: every row of every store, by the name of its store, then by its key.
export type Dump = { readonly rows: readonly Row[] };

// value: what a reset emptied, by name: every store the program fills again by itself, and no other.
export type Reset = { readonly emptied: readonly string[] };

export const noStore = new Mode({
    code: 'memory.no-store',
    repair: 'print the whole memory to read the name of each store',
    type: notFound,
    when: 'the memory keeps no store of that name',
});

export const closed = new Mode({
    code: 'memory.closed',
    repair: 'open Spwn, then ask again',
    type: failed,
    when: 'the memory is not open: only the engine opens it, once it holds its folder',
});

export const foreign = new Mode({
    code: 'memory.foreign',
    repair: 'move aside what stands at that place, then open Spwn again: the engine makes its memory there',
    type: refused,
    when: 'what stands at the place of the memory is not a file of its own',
});

export const newer = new Mode({
    code: 'memory.newer',
    repair: 'open the newer build again, or quit it and keep the memory as it is',
    type: refused,
    when: 'the memory was written by a newer build of the program, so this one neither reads it nor writes over it',
});

export const unopened = new Mode({
    code: 'memory.unopened',
    repair: 'read the cause above, then open Spwn again',
    type: failed,
    when: 'the memory could not be opened, so the engine does not start',
});

export const stepFailed = new Mode({
    code: 'memory.step-failed',
    repair: 'report it with the step named above: the memory and its copy are kept as they were',
    type: failed,
    when: 'a step that brings the memory to the shape of this build failed: the memory is as it was before the first step, and its copy is kept beside it',
});

const row = wire.document('Row', { document: wire.text(), key: wire.text(), store: wire.text() });

const dump = wire.document('Dump', { rows: wire.list(row) });

const reset = wire.document('Reset', { emptied: wire.list(wire.text()) });

const dumpInputs = {
    store: { help: 'one store of the memory, by its name', how: 'flag' },
} as const;

export const print: Reads<typeof dumpInputs, Dump> = {
    answers: dump,
    errors: [noStore, closed],
    example: 'memory dump --store machine.machines',
    inputs: dumpInputs,
    mark: 'reads',
    name: 'memory.dump',
    summary: 'Print what the program remembers, as sorted text: every document of every store.',
};

export const empty: Confirms<Readonly<Record<never, never>>, Reset> = {
    answers: reset,
    confirm: () => ({ consequence: 'what the program remembers and fills again by itself' }),
    errors: [closed],
    example: 'reset --confirm reset',
    inputs: {},
    mark: 'confirm',
    name: 'memory.reset',
    summary:
        'Empty what the program can fill again by itself, and nothing only the owner can redo.',
    word: 'reset',
};

// value: the rows of the memory as a step changes them, inside the one step the whole chain runs in.
export type Rows = {
    readonly delete: (store: string, key: string) => void;
    readonly list: (store: string) => readonly Kept[];
    readonly put: (store: string, key: string, document: Uint8Array) => void;
};

// value: one numbered step that brings the documents of the memory from one shape to the next, forward only. It
// changes rows through what it is handed, inside the one step the whole chain runs in, and says what it does; a step
// that throws fails the chain.
// invariant: a step names each kept store whose shape it leaves, with the print of that shape, so a kept store whose
// description moved with no step is refused.
export type Step = {
    readonly change: (rows: Rows) => void;
    readonly number: number;
    readonly says: string;
    readonly shapes: Readonly<Record<string, string>>;
};

// value: what the system says of a file at a bare name of the memory's folder, read with no link followed: where it
// is, its kind, its mode, how many names it has, how long it is and whose.
export type Found = {
    readonly dev: bigint;
    readonly ino: bigint;
    readonly kind: 'file' | 'folder' | 'link' | 'other' | 'socket';
    readonly mode: number;
    readonly nlink: number;
    readonly size: number;
    readonly uid: number;
};

// value: the folder of the memory as the engine's composition hands it, held by a descriptor: what stands at a bare
// name in it, nothing when nothing does, read with no link followed; the file made at a bare name, through the
// descriptor, at 0600 when it is missing and never through a link, which it answers `link` for; the path from the root
// the folder is held at, under which the database opens a bare name; whether that path still leads to the folder held;
// a file moved from one bare name to another, over what stood there; a file removed; the folder's names written to
// the disk; and the user the process runs as. Any other refusal of the system is thrown.
export type Place = {
    readonly at: (name: string) => Promise<Found | undefined>;
    readonly here: () => Promise<boolean>;
    readonly made: (name: string) => Promise<'link' | Found>;
    readonly moved: (from: string, to: string) => Promise<void>;
    readonly path: string;
    readonly removed: (name: string) => Promise<void>;
    readonly synced: () => Promise<void>;
    readonly uid: number;
};
