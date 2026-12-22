import type { InputOf, Plans, Reads } from '../../../kernel/call/call.ts';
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
    unknown,
    unknownMachine,
} from './modes.ts';

// invariant: a grant is the owner's approval and nothing more until a build hands a machine its secrets: every place a
// person reads of one says so in these words, never that the machine receives anything.
export const undelivered = 'no build of Spwn hands the value to a machine yet';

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
    to: { help: `the machine of this Mac you approve; ${undelivered}`, how: 'flag' },
} as const;

const revokeInput = {
    secret: secretInput,
    from: { help: 'the machine of this Mac your approval names', how: 'flag' },
} as const;

export type AddInput = InputOf<typeof addInput>;
export type RemoveInput = InputOf<typeof removeInput>;
export type GrantInput = InputOf<typeof grantInput>;
export type RevokeInput = InputOf<typeof revokeInput>;

// value: one secret as every reader sees it: its name, its kind, the machines of this Mac it is granted to, sorted,
// and when it was kept, in UTC. Never its value: no call answers one.
const row = wire.document('VaultRow', {
    name: wire.text(),
    kind: wire.text(),
    granted: wire.list(wire.text()),
    added: wire.text(),
});

export type Row = {
    readonly added: string;
    readonly granted: readonly string[];
    readonly kind: string;
    readonly name: string;
};

// value: the secrets this Mac keeps, in the order they were kept; empty, never absent.
const listing = wire.document('VaultListing', { secrets: wire.list(row) });

export type Listing = { readonly secrets: readonly Row[] };

// value: a secret removed, and the machines whose grant ended with it.
const removed = wire.document('Removed', { name: wire.text(), ended: wire.list(wire.text()) });

export type Removed = { readonly ended: readonly string[]; readonly name: string };

// value: an approval recorded, and in `note` what it does not do yet.
const granted = wire.document('Granted', {
    secret: wire.text(),
    to: wire.text(),
    note: wire.text(),
});

export type Granted = { readonly note: string; readonly secret: string; readonly to: string };

const revoked = wire.document('Revoked', { secret: wire.text(), from: wire.text() });

export type Revoked = { readonly from: string; readonly secret: string };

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
    summary: `List the secrets this Mac keeps, by name and kind, and the machines you approved for each; never a value. An approval is a record: ${undelivered}.`,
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
    summary: 'Remove a secret from the vault, with every grant made from it.',
};

export const grant: Plans<typeof grantInput, Granted> = {
    answers: granted,
    errors: [
        far,
        unknown,
        unknownMachine,
        benchDenied,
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
    summary: `Record your approval for one of this Mac's machines to use a secret, until revoked; you are asked at this Mac every time, and ${undelivered}.`,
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
        'Take back your approval for a machine to use a secret; the secret stays in the vault.',
};
