import { wire } from '../../../kernel/schema/schema.ts';

// value: what became of the copy of a secret in one machine it is granted to, in a few words: read there as the call
// answers, or said not read.
const copy = wire.document('VaultCopy', { machine: wire.text(), copy: wire.text() });

export type Copy = { readonly copy: string; readonly machine: string };

// value: one secret as every reader sees it: its name, its kind, the machines of this Mac it is granted to, sorted,
// when it was kept, in UTC, the file each of those machines reads it in with what became of each copy, none while there
// is none, and what a person does of an approval that gives a machine nothing. Never its value: no call answers one.
export const row = wire.document('VaultRow', {
    name: wire.text(),
    kind: wire.text(),
    granted: wire.list(wire.text()),
    added: wire.text(),
    file: wire.sometimes(wire.text()),
    copies: wire.sometimes(wire.list(copy)),
    next: wire.sometimes(wire.text()),
});

export type Row = {
    readonly added: string;
    readonly copies?: readonly Copy[];
    readonly file?: string;
    readonly granted: readonly string[];
    readonly kind: string;
    readonly name: string;
    readonly next?: string;
};

// value: a removal that was cut short: the secret, the machines that hold a copy still or could not be read, and what
// a person does to finish it.
const unfinished = wire.document('VaultUnfinished', {
    name: wire.text(),
    copies: wire.sometimes(wire.list(copy)),
    next: wire.text(),
});

export type Unfinished = {
    readonly copies?: readonly Copy[];
    readonly name: string;
    readonly next: string;
};

// value: the secrets this Mac keeps, in the order they were kept; empty, never absent. And the removals not finished,
// absent when there is none.
export const listing = wire.document('VaultListing', {
    secrets: wire.list(row),
    unfinished: wire.sometimes(wire.list(unfinished)),
});

export type Listing = {
    readonly secrets: readonly Row[];
    readonly unfinished?: readonly Unfinished[];
};
