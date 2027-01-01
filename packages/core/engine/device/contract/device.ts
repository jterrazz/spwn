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
import { address } from './address.ts';
import type { Address } from './address.ts';
import {
    ambiguous,
    badChannels,
    badKey,
    badName,
    changed,
    duplicate,
    noKey,
    noPresence,
    otherBuild,
    ownKey,
    presenceRefused,
    rolledBack,
    unchecked,
    unknown,
} from './modes.ts';

const listInput = {} as const;

const keyInput = {} as const;

const showInput = {
    device: {
        help: "a device's name, as devices list says it; this Mac when none is named",
        how: 'argument-optional',
    },
} as const;

const pairInput = {
    name: { help: 'the name this Mac gives the device', how: 'argument' },
    key: {
        help: "the device's public key line, its type then its base64; never a private key",
        how: 'flag',
    },
    channels: {
        help: 'the channels it may use, comma separated, each a family of calls; every channel when none',
        how: 'flag',
    },
} as const;

const forgetInput = {
    device: { help: 'the name of a linked Mac or paired device in devices list', how: 'argument' },
} as const;

export type ShowInput = InputOf<typeof showInput>;
export type PairInput = InputOf<typeof pairInput>;
export type ForgetInput = InputOf<typeof forgetInput>;

// value: one device as every reader sees it: the name this Mac gave it, its key's fingerprint and never its key, the
// channels it may use, and when it was paired, in UTC.
const row = wire.document('Row', {
    name: wire.text(),
    fingerprint: wire.text(),
    channels: wire.list(wire.text()),
    paired: wire.text(),
});

export type Row = {
    readonly channels: readonly string[];
    readonly fingerprint: string;
    readonly name: string;
    readonly paired: string;
};

// value: the book as it is listed: this Mac's key by its fingerprint, empty on a Mac with no device key; whether the
// book changed outside Spwn, or could not be checked yet, either of which leaves nothing of it trusted; the devices it
// trusts, and the ones whose seal failed, which reach nothing until they are paired again. Both lists are empty, never
// absent.
const listing = wire.document('Listing', {
    fingerprint: wire.text(),
    changed: wire.bool(),
    unchecked: wire.bool(),
    devices: wire.list(row),
    broken: wire.list(row),
    linked: wire.sometimes(wire.list(address)),
});

export type Listing = {
    readonly linked?: readonly Address[];
    readonly broken: readonly Row[];
    readonly changed: boolean;
    readonly devices: readonly Row[];
    readonly fingerprint: string;
    readonly unchecked: boolean;
};

// value: one device shown, or this Mac when none is named, which no book holds: its channels are then every one a
// device may be paired for, by name.
const shown = wire.document('Shown', {
    chip: wire.sometimes(wire.text()),
    cores: wire.sometimes(wire.integer()),
    memoryBytes: wire.sometimes(wire.integer()),
    uptimeSeconds: wire.sometimes(wire.integer()),
    name: wire.text(),
    this: wire.bool(),
    fingerprint: wire.text(),
    channels: wire.list(wire.text()),
    paired: wire.text(),
});

export type Hardware = {
    readonly chip?: string;
    readonly cores?: number;
    readonly memoryBytes?: number;
    readonly uptimeSeconds?: number;
};

export type Shown = Hardware & {
    readonly channels: readonly string[];
    readonly fingerprint: string;
    readonly name: string;
    readonly paired: string;
    readonly this: boolean;
};

// value: this Mac's device key as another Mac pairs it: the public line, its type then its base64, and its fingerprint,
// the one `devices show` says, and whether this asking made the key or found it. The private half never leaves the
// enclave, so no answer can hold it.
const keyed = wire.document('Keyed', {
    key: wire.text(),
    fingerprint: wire.text(),
    made: wire.bool(),
});

export type Keyed = {
    readonly fingerprint: string;
    readonly key: string;
    readonly made: boolean;
};

const forgot = wire.document('Forgot', { name: wire.text() });

export type Forgot = { readonly name: string };

// value: one entry as the book keeps it: the name, the fingerprint of the key, never the key, the channels, when it
// was paired, and the seal, this Mac's device key's signature of the rest.
export type Entry = {
    readonly added: string;
    readonly channels: readonly string[];
    readonly fingerprint: string;
    readonly name: string;
    readonly seal: string;
};

// value: the book as the memory keeps it, one document: its generation and its entries in the order they were paired.
export type BookDocument = { readonly devices: readonly Entry[]; readonly generation: string };

const nameType = string(pattern('^[a-z][a-z0-9-]{0,62}$', 'small letters, digits and dashes'));
const fingerprintType = string(
    pattern('^SHA256:[A-Za-z0-9+/]{43}$', 'the SHA-256 fingerprint of a key'),
);
const generationType = string(pattern('^[0-9]{1,16}$', 'a whole number'));
const wordType = string(nonEmpty());
const channelsType = listOf(wordType, unique());

const entry = object('a device', 'One device this Mac lets in.', {
    name: required(nameType, 'the name this Mac gave the device', label),
    fingerprint: required(fingerprintType, 'the fingerprint of its public key', label),
    channels: required(channelsType, 'the channels it may use', label),
    added: required(wordType, 'when it was paired, in UTC', label),
    seal: required(wordType, "this Mac's signature of the entry", label),
});

const bookRoot = object('a device book', 'The devices this Mac lets in, at one generation.', {
    generation: required(generationType, 'the change that wrote the book', label),
    devices: required(listOf(entry), 'the devices, in the order they were paired', label),
});

export const bookOf = new Document({
    address: 'packages/core/engine/device/README.md',
    kind: 'device-book',
    root: bookRoot,
});

export const list: Reads<typeof listInput, Listing> = {
    answers: listing,
    errors: [rolledBack],
    example: 'devices list',
    fresh: {
        after: [
            'devices.forget',
            'devices.key',
            'devices.link',
            'devices.pair',
            'memory.reset',
            'needs.fix',
            'setup.init',
        ],
        most: 300,
    },
    inputs: listInput,
    mark: 'reads',
    name: 'devices.list',
    scope: 'never',
    summary:
        'List paired devices by name and key fingerprint and outbound SSH routes to linked Macs.',
};

export const show: Reads<typeof showInput, Shown> = {
    answers: shown,
    errors: [unknown, rolledBack],
    example: 'devices show phone',
    inputs: showInput,
    mark: 'reads',
    name: 'devices.show',
    scope: 'never',
    summary:
        "Show one device, or this Mac when none is named: its name, its key's fingerprint and never its key, its channels.",
};

export const key: Plans<typeof keyInput, Keyed> = {
    answers: keyed,
    errors: [noKey],
    example: 'devices key',
    inputs: keyInput,
    mark: 'plans',
    name: 'devices.key',
    scope: 'never',
    summary:
        "Print this Mac's device key, the public line another Mac pairs it by, and its fingerprint; never its private half. The key is made if there is none.",
};

export const pair: Plans<typeof pairInput, Row> = {
    answers: row,
    errors: [
        badName,
        badKey,
        badChannels,
        changed,
        duplicate,
        ownKey,
        noKey,
        presenceRefused,
        noPresence,
        unchecked,
        otherBuild,
        rolledBack,
    ],
    example: "devices pair phone --key 'ssh-ed25519 AAAA...'",
    inputs: pairInput,
    mark: 'plans',
    name: 'devices.pair',
    scope: 'never',
    summary:
        'Let a device in by its public key, asking you at this Mac each time; nothing reaches this Mac before you accept.',
};

export const forget: Plans<typeof forgetInput, Forgot> = {
    answers: forgot,
    confirm: (input) => ({
        consequence: `remove the outbound route to ${input.device} if linked, or revoke its access to this Mac through Spwn if paired. SSH access is unchanged.`,
    }),
    errors: [ambiguous, changed, unknown, unchecked, otherBuild, rolledBack],
    example: 'devices forget phone --confirm phone',
    inputs: forgetInput,
    mark: 'plans',
    name: 'devices.forget',
    names: 'device',
    scope: 'never',
    summary:
        'Remove a linked Mac’s outbound route or revoke a paired device’s access to this Mac through Spwn. SSH access is unchanged.',
};
