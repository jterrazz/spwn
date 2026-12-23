import type { InputOf, Plans, Reads } from '../../../kernel/call/call.ts';
import { undoneIn } from '../../../kernel/call/undone.ts';
import {
    Document,
    label,
    list as listOf,
    nonEmpty,
    object,
    pattern,
    required,
    string,
    unique,
    wire,
} from '../../../kernel/schema/schema.ts';
import {
    alreadyGranted,
    appeared,
    badKind,
    badName,
    benchDenied,
    blank,
    duplicate,
    far,
    keychainLocked,
    keychainUntrusted,
    noField,
    noKeychain,
    noPresence,
    noSignIn,
    notGranted,
    presenceRefused,
    unfit,
    unknown,
    unknownMachine,
    unproved,
    unreached,
} from './modes.ts';

const listInput = {} as const;

const addInput = {
    name: { help: 'the name you give the secret', how: 'argument' },
    kind: { help: 'what it is: password, token or key; token when none', how: 'flag' },
    'from-sign-in': {
        help: "this Mac's own sign-in to that service, which no build reads yet",
        how: 'flag',
        unsaid: true,
    },
} as const;

const secretInput = {
    help: 'the name of a secret, as vault list says it',
    how: 'argument',
} as const;

const removeInput = { secret: secretInput } as const;

const grantInput = {
    secret: secretInput,
    to: { help: 'the Linux machine of this Mac that is handed the value', how: 'flag' },
} as const;

const revokeInput = {
    secret: secretInput,
    from: { help: 'the machine of this Mac your approval names', how: 'flag' },
} as const;

export type AddInput = InputOf<typeof addInput>;
export type RemoveInput = InputOf<typeof removeInput>;
export type GrantInput = InputOf<typeof grantInput>;
export type RevokeInput = InputOf<typeof revokeInput>;

// value: what became of the copy of a secret in one machine it is granted to, in a few words: read there as the call
// answers, or said not read.
const copy = wire.document('VaultCopy', { machine: wire.text(), copy: wire.text() });

export type Copy = { readonly copy: string; readonly machine: string };

// value: one secret as every reader sees it: its name, its kind, the machines of this Mac it is granted to, sorted,
// when it was kept, in UTC, and the file each of those machines reads it in with what became of each copy, none while
// there is none. Never its value: no call answers one.
const row = wire.document('VaultRow', {
    name: wire.text(),
    kind: wire.text(),
    granted: wire.list(wire.text()),
    added: wire.text(),
    file: wire.sometimes(wire.text()),
    copies: wire.sometimes(wire.list(copy)),
});

export type Row = {
    readonly added: string;
    readonly copies?: readonly Copy[];
    readonly file?: string;
    readonly granted: readonly string[];
    readonly kind: string;
    readonly name: string;
};

// value: the secrets this Mac keeps, in the order they were kept; empty, never absent.
const listing = wire.document('VaultListing', { secrets: wire.list(row) });

export type Listing = { readonly secrets: readonly Row[] };

const lefts = wire.sometimes(wire.list(wire.text()));

// value: a secret removed, the machines whose grant ended with it, and the ones whose copy could not be deleted, which
// goes once each is stopped.
const removed = wire.document('Removed', {
    name: wire.text(),
    ended: wire.list(wire.text()),
    left: lefts,
});

export type Removed = {
    readonly ended: readonly string[];
    readonly left?: readonly string[];
    readonly name: string;
};

// value: an approval recorded: in `note` whether the machine holds the value, in `use` how a program of it reads it, and in
// `left` the machine when it runs and was not handed it.
const granted = wire.document('Granted', {
    secret: wire.text(),
    to: wire.text(),
    note: wire.text(),
    use: wire.text(),
    left: lefts,
});

export type Granted = {
    readonly left?: readonly string[];
    readonly note: string;
    readonly secret: string;
    readonly to: string;
    readonly use: string;
};

// value: an approval ended: in `note` what became of the copy, and in `left` the machine when it could not be deleted.
const revoked = wire.document('Revoked', {
    secret: wire.text(),
    from: wire.text(),
    note: wire.text(),
    left: lefts,
});

export type Revoked = {
    readonly from: string;
    readonly left?: readonly string[];
    readonly note: string;
    readonly secret: string;
};

// value: one secret as the book keeps it: its name, its kind, when it was kept, and the machines it is granted to.
// Its value is kept in this Mac's keychain, never here.
export type Entry = {
    readonly added: string;
    readonly granted: readonly string[];
    readonly kind: string;
    readonly name: string;
};

// value: the book of the vault as the memory keeps it, one document: every secret by its name, in the order kept.
export type BookDocument = { readonly secrets: readonly Entry[] };

const nameType = string(pattern('^[a-z][a-z0-9-]{0,62}$', 'small letters, digits and dashes'));
const kindType = string(pattern('^(password|token|key)$', 'password, token or key'));
const wordType = string(nonEmpty());
const grantedType = listOf(wordType, unique());

const entry = object('a secret', 'One secret this Mac keeps, by its name.', {
    name: required(nameType, 'the name the secret is kept under', label),
    kind: required(kindType, 'what it is', label),
    added: required(wordType, 'when it was kept, in UTC', label),
    granted: required(grantedType, 'the machines of this Mac it is granted to', label),
});

const bookRoot = object(
    'a vault book',
    'The secrets this Mac keeps, and the machines each is granted to.',
    {
        secrets: required(listOf(entry), 'the secrets, in the order they were kept', label),
    },
);

export const bookOf = new Document({
    address: 'core/engine/vault/README.md',
    kind: 'vault-book',
    root: bookRoot,
});

export const list: Reads<typeof listInput, Listing> = {
    answers: listing,
    errors: [far],
    example: 'vault list',
    inputs: listInput,
    mark: 'reads',
    name: 'vault.list',
    summary:
        'List the secrets this Mac keeps, by name and kind, the machines you approved for each, the file they read it in and whether each holds it now; never a value.',
};

export const add: Plans<typeof addInput, Row> = {
    answers: row,
    errors: [
        far,
        badName,
        badKind,
        duplicate,
        appeared,
        blank,
        noField,
        noSignIn,
        keychainLocked,
        keychainUntrusted,
        noKeychain,
    ],
    example: 'vault add deploy-token --kind token',
    inputs: addInput,
    mark: 'plans',
    name: 'vault.add',
    secret: true,
    summary: "Keep a secret in this Mac's vault: its value is typed in a field this Mac shows.",
};

// value: what ends a copy that could not be deleted from the memory of a machine.
const stopping =
    '`machines stop` with the name of each one left, since the copy goes with its memory';

export const remove: Plans<typeof removeInput, Removed> = {
    answers: removed,
    confirm: (input) => ({
        consequence: `the secret ${input.secret}, kept nowhere else, and every grant made from it`,
    }),
    errors: [far, unknown, keychainLocked, keychainUntrusted, noKeychain],
    example: 'vault remove deploy-token --yes',
    inputs: removeInput,
    mark: 'plans',
    name: 'vault.remove',
    secret: true,
    summary:
        'Remove a secret from the vault, with every grant made from it and the copies its machines hold.',
    undone: undoneIn(removed, stopping, ({ left = [] }) => left),
};

export const grant: Plans<typeof grantInput, Granted> = {
    answers: granted,
    errors: [
        far,
        unknown,
        unknownMachine,
        benchDenied,
        unproved,
        unfit,
        unreached,
        alreadyGranted,
        keychainLocked,
        keychainUntrusted,
        noKeychain,
        presenceRefused,
        noPresence,
    ],
    example: 'vault grant deploy-token --to build',
    inputs: grantInput,
    mark: 'plans',
    name: 'vault.grant',
    secret: true,
    summary:
        "Approve one of this Mac's Linux machines for a secret; you are asked at this Mac every time. The machine holds the value in its memory, now and each time Spwn starts it, until you revoke it.",
    undone: undoneIn(granted, '`machines restart` with that machine', ({ left = [] }) => left),
};

export const revoke: Plans<typeof revokeInput, Revoked> = {
    answers: revoked,
    confirm: (input) => ({
        consequence: `your approval for ${input.from} to use ${input.secret}, until you grant it again`,
    }),
    errors: [far, unknown, notGranted],
    example: 'vault revoke deploy-token --from build --yes',
    inputs: revokeInput,
    mark: 'plans',
    name: 'vault.revoke',
    secret: true,
    summary:
        'Take back your approval for a machine to use a secret, and the copy it holds; the secret stays in the vault.',
    undone: undoneIn(revoked, stopping, ({ left = [] }) => left),
};
