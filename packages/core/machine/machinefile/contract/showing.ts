import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { refusal } from './documents.ts';
import type { Refusal } from './documents.ts';
import { noFile, unreadable } from './modes.ts';

export const showInput = {
    machinefile: {
        help: 'the Machinefile, by its Library name or a path of the project',
        how: 'argument',
        path: true,
    },
} as const;

export type ShowInput = InputOf<typeof showInput>;

// value: a piece of a Machinefile, by the name that finds it: the name a person reads and the source it lives in, empty
// when the Library does not hold it.
export type Piece = { readonly name: string; readonly source: string; readonly title: string };

// value: a piece as a file lists it: the file that does (`from`), this one or one it extends; the manager that gives it
// when the Library does not (`via`); and why it cannot be read, when it cannot.
export type Part = Piece & {
    readonly from: string;
    readonly problem?: string;
    readonly via?: string;
};

export type Pack = Part & { readonly plugins: readonly Piece[] };

// value: the size a file asks; each value it does not say is left out.
export type Size = {
    readonly cpus?: number;
    readonly disk?: string;
    readonly from: string;
    readonly memory?: string;
};

// value: what a Machinefile is made of, each part beside the file that gives it: the files it builds on (`extends`),
// the system it starts from (`image`), its size, what it lets a machine ask of Spwn (`scopes`), whether it protects one
// (`protected`), its packs opened, its plugins, and every other key. `writable` says
// whether `library.change` may change the file, `change` is the start of the command that does, none when it may not, and
// `sum` is the one it is held to. A file refused says what could be
// read, and why in `refused`.
export type Composition = {
    readonly file: string;
    readonly path?: string;
    readonly writable: boolean;
    readonly summary: string;
    readonly sum?: string;
    readonly extends: readonly string[];
    readonly image?: { readonly from: string; readonly name: string };
    readonly size?: Size;
    readonly scopes?: { readonly from: string; readonly names: readonly string[] };
    readonly protected?: { readonly from: string; readonly value: boolean };
    readonly packs: readonly Pack[];
    readonly plugins: readonly Part[];
    readonly others: readonly { readonly from: string; readonly key: string }[];
    readonly refused: readonly Refusal[];
    readonly change?: string;
};

const text = wire.text();
const maybe = wire.sometimes(text);
const piece = { name: text, title: text, source: text };
const part = { ...piece, from: text, via: maybe, problem: maybe };
const inside = wire.document('MachinefilePiece', piece);
const pack = wire.document('MachinefilePack', { ...part, plugins: wire.list(inside) });
const other = wire.document('MachinefileOther', { key: text, from: text });
const image = wire.document('MachinefileImage', { name: text, from: text });
const size = wire.document('MachinefileSize', {
    cpus: wire.sometimes(wire.integer()),
    memory: maybe,
    disk: maybe,
    from: text,
});

const scopes = wire.document('MachinefileScopes', { names: wire.list(text), from: text });
const guarded = wire.document('MachinefileProtected', { value: wire.bool(), from: text });

export const composition = wire.document('MachinefileComposition', {
    file: text,
    path: maybe,
    writable: wire.bool(),
    summary: text,
    sum: maybe,
    extends: wire.list(text),
    image: wire.sometimes(image),
    size: wire.sometimes(size),
    scopes: wire.sometimes(scopes),
    protected: wire.sometimes(guarded),
    packs: wire.list(pack),
    plugins: wire.list(wire.document('MachinefilePart', part)),
    others: wire.list(other),
    refused: wire.list(refusal),
    change: maybe,
});

export const showOf: Reads<typeof showInput, Composition> = {
    answers: composition,
    errors: [noFile, unreadable],
    example: 'machinefile show @spwn/developer',
    // value: the owner of each key judges the file, so any act may change what is refused; an edit by hand is no act.
    fresh: { after: ['*'], most: 30 },
    here: () => true,
    inputs: showInput,
    mark: 'reads',
    name: 'machinefile.show',
    scope: 'never',
    summary:
        'Show what a Machinefile is made of: its parents, image, size, scopes, packs and plugins, each with where it comes from.',
};
