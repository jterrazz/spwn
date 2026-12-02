import type { Acts, Confirms, InputOf, Reads } from '../../../kernel/call/call.ts';
import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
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

const listInput = {} as const;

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
    device: { help: 'the name of a paired device, as devices list says it', how: 'argument' },
} as const;

export type ListInput = InputOf<typeof listInput>;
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
});

export type Listing = {
    readonly broken: readonly Row[];
    readonly changed: boolean;
    readonly devices: readonly Row[];
    readonly fingerprint: string;
    readonly unchecked: boolean;
};

// value: one device shown, or this Mac when none is named, which no book holds: its channels are then every one a
// device may be paired for, by name.
const shown = wire.document('Shown', {
    name: wire.text(),
    this: wire.bool(),
    fingerprint: wire.text(),
    channels: wire.list(wire.text()),
    paired: wire.text(),
});

export type Shown = {
    readonly channels: readonly string[];
    readonly fingerprint: string;
    readonly name: string;
    readonly paired: string;
    readonly this: boolean;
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

const entry = object('a device', 'One device this Mac lets in.', {
    name: required(
        string(pattern('^[a-z][a-z0-9-]{0,62}$', 'small letters, digits and dashes')),
        'the name this Mac gave the device',
        label,
    ),
    fingerprint: required(
        string(pattern('^SHA256:[A-Za-z0-9+/]{43}$', 'the SHA-256 fingerprint of a key')),
        'the fingerprint of its public key',
        label,
    ),
    channels: required(listOf(string(nonEmpty()), unique()), 'the channels it may use', label),
    added: required(string(nonEmpty()), 'when it was paired, in UTC', label),
    seal: required(string(nonEmpty()), "this Mac's signature of the entry", label),
});

export const bookOf = new Document({
    address: 'core/engine/device/README.md',
    kind: 'device-book',
    root: object('a device book', 'The devices this Mac lets in, at one generation.', {
        generation: required(
            string(pattern('^[0-9]{1,16}$', 'a whole number')),
            'the change that wrote the book',
            label,
        ),
        devices: required(listOf(entry), 'the devices, in the order they were paired', label),
    }),
});

export const badName = new Mode({
    code: 'device.bad-name',
    repair: 'name the device again, as `phone` or `mini`',
    type: refused,
    when: 'a device is named with small letters, digits and dashes, a letter first, 63 at most',
});

export const badKey = new Mode({
    code: 'device.bad-key',
    repair: 'copy the public key line from the device itself, never its private key',
    type: refused,
    when: 'what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64',
});

export const badChannels = new Mode({
    code: 'device.bad-channels',
    repair: 'name each channel once, as `spwn devices show` lists them for this Mac, or leave --channels out for every channel',
    type: refused,
    when: '--channels names a channel this program does not have, or one twice',
});

export const duplicate = new Mode({
    code: 'device.duplicate',
    repair: 'forget the device named after the colon first, or pair this one under another name',
    type: refused,
    when: 'a device of that name or with that key is already paired',
});

export const ownKey = new Mode({
    code: 'device.own-key',
    repair: 'pair the other device with its own key, read on that device',
    type: refused,
    when: "the key is this Mac's own device key, which no book holds",
});

export const noKey = new Mode({
    code: 'device.no-key',
    repair: "pair the device from a build of Spwn that holds this Mac's device key",
    type: failed,
    when: 'no device key seals the book here, since this build reaches no Secure Enclave',
});

export const presenceRefused = new Mode({
    code: 'device.presence-refused',
    repair: 'pair it again and accept at this Mac',
    type: refused,
    when: 'you declined at this Mac, so the device was not let in',
});

export const noPresence = new Mode({
    code: 'device.no-presence',
    repair: 'pair it again at this Mac, where it can ask you',
    type: failed,
    when: 'this Mac could not ask you to accept, so the device was not let in',
});

export const unchecked = new Mode({
    code: 'device.unchecked',
    repair: "unlock this Mac's login keychain, then ask again",
    type: failed,
    when: 'the login keychain could not be read, so the book is not checked and nothing is written to it',
});

export const rolledBack = new Mode({
    code: 'device.rolled-back',
    repair: 'quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since',
    type: failed,
    when: 'the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted',
});

export const unknown = new Mode({
    code: 'device.unknown',
    repair: 'run `spwn devices list` to read the name of each device',
    type: notFound,
    when: 'this Mac paired no device of that name',
});

export const unpaired = new Mode({
    code: 'device.unpaired',
    repair: 'pair the device at this Mac with `spwn devices pair`, then ask again',
    type: refused,
    when: 'the key that asks is held by no device this Mac trusts, so nothing is answered',
});

export const channelOff = new Mode({
    code: 'device.channel-off',
    repair: 'forget the device and pair it again with this channel named in --channels',
    type: refused,
    when: 'the device was not paired for this channel, so the call is not answered',
});

export const hereOnly = new Mode({
    code: 'device.here-only',
    repair: 'run it at this Mac itself',
    type: refused,
    when: 'the call reads or changes what this Mac trusts, or its input names a path of the Mac that answers, so it is answered at this Mac alone and never to a device',
});

export const list: Reads<typeof listInput, Listing> = {
    answers: listing,
    errors: [rolledBack],
    example: 'devices list',
    inputs: listInput,
    mark: 'reads',
    name: 'devices.list',
    summary:
        "List the devices this Mac lets in, each by the name this Mac gave it and its key's fingerprint.",
};

export const show: Reads<typeof showInput, Shown> = {
    answers: shown,
    errors: [unknown, rolledBack],
    example: 'devices show phone',
    inputs: showInput,
    mark: 'reads',
    name: 'devices.show',
    summary:
        "Show one device, or this Mac when none is named: its name, its key's fingerprint and never its key, its channels.",
};

export const pair: Acts<typeof pairInput, Row> = {
    answers: row,
    errors: [
        badName,
        badKey,
        badChannels,
        duplicate,
        ownKey,
        noKey,
        presenceRefused,
        noPresence,
        unchecked,
        rolledBack,
    ],
    example: "devices pair phone --key 'ssh-ed25519 AAAA...'",
    inputs: pairInput,
    mark: 'acts',
    name: 'devices.pair',
    summary:
        'Let a device in by its public key, asking you at this Mac each time; nothing reaches this Mac before you accept.',
};

export const forget: Confirms<typeof forgetInput, Forgot> = {
    answers: forgot,
    confirm: (input) => ({
        consequence: `the pairing of ${input.device}, which reaches nothing of this Mac until it is paired again`,
    }),
    errors: [unknown, unchecked, rolledBack],
    example: 'devices forget phone --confirm phone',
    inputs: forgetInput,
    mark: 'confirm',
    name: 'devices.forget',
    names: 'device',
    summary:
        'Stop letting a device in: it reaches nothing of this Mac from then on, and nothing is deleted on it.',
};
