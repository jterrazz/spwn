import { admittedFor } from '../../../../../engine/device/contract/presented.ts';
import { rootRefused } from '../../../../../engine/system/contract/errors.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { thisMacCreation } from '../../../../../kernel/record/forgotten.ts';
import { declare, kept, open } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import {
    bool,
    Document,
    enumOf,
    label,
    list,
    nonEmpty,
    object,
    optional,
    pattern,
    required,
    string,
    unique,
} from '../../../../../kernel/schema/schema.ts';
import { noMachine, unpinned } from '../../../contract/modes.ts';
import { macOS } from '../../domain/machine.ts';
import { folded, guestNamed } from '../../domain/name.ts';
import { bridged, nat } from '../../domain/network.ts';
import type { Networking } from '../../domain/network.ts';
import type { Word } from '../../domain/upheld.ts';
import { hostKey } from './lockdown.ts';

// value: the system of a machine whose record is written before it is made, and so before its system is read.
export const unread = 'unread';

const anId = string(pattern('^[a-z0-9][a-z0-9-]{0,62}$', 'small letters, digits and dashes'));
const filled = string(nonEmpty());
const folders = list(filled, unique());
const pinnedKey = string(
    pattern(
        '^ssh-ed25519 [A-Za-z0-9+/]{68}$',
        'the type ssh-ed25519, a space, then the key in base64',
    ),
);
const systems = enumOf(
    { says: 'macOS', value: 'macos' },
    { says: 'Linux', value: 'linux' },
    {
        says: 'not read yet: the record is written before its machine is made, and a machine of an unread system counts as one running macOS',
        value: unread,
    },
);

const networks = enumOf(
    { says: 'behind this Mac, reached by the Mac and its other machines alone', value: nat },
    { says: 'bridged onto the network this Mac is on', value: bridged },
);

const words = enumOf(
    {
        says: 'that it run, so a machine kept running is started again when it stops',
        value: 'running',
    },
    { says: 'that it be stopped, so nothing starts it but its owner', value: 'stopped' },
);

const root = object('a machine record', 'One machine the engine of this Mac made.', {
    id: required(
        anId,
        'the id of the machine, the key of its record, which every program knows it by and which never changes',
        label,
    ),
    name: required(filled, 'the name of the machine, as the owner typed it', label),
    image: required(filled, 'the image it was made from', label),
    system: required(systems, 'the system it runs', label),
    made: required(filled, 'when it was made, in UTC', label),
    guest: optional(filled, 'the identity of the throwaway guest at completion', label),
    completed: optional(
        filled,
        'UTC instant when throwaway creation finished, absent on earlier records',
        label,
    ),
    ephemeral: optional(
        bool(),
        'a throwaway, which a cleanup deletes once stopped; a machine is kept when it is left out',
        label,
    ),
    lockdown: optional(
        bool(),
        'whether it is locked down at each start, as its image said when it was made; read from its image when left out',
        label,
    ),
    mounts: optional(
        folders,
        "the folders of the owner's home it shares at each start, each by its path from the home; none when left out",
        label,
    ),
    network: optional(
        networks,
        'where it runs once locked down, if its image is: behind this Mac or on its network; bridged when left out, as every machine made before a network was asked',
        label,
    ),
    host_key: optional(
        pinnedKey,
        'the host key its first lockdown printed, pinned; none before its first lockdown',
        label,
    ),
    word: optional(
        words,
        'the last thing its owner asked of it, by a start, a restart or a stop; none before the first',
        label,
    ),
    operation: optional(
        filled,
        'the token of the make that wrote it, while that make runs: a make acts only on the record that holds its own; none once the machine is made',
        label,
    ),
});

// value: what the engine keeps of a machine it made, on this Mac, in its own memory: its id and its name, the image it
// was made from, the system it runs, and when. A record is the fact that Spwn made the machine: a guest of the folder with no
// record is one made by hand, and is never listed, started or deleted here.
// invariant: the record lives in the memory of the engine on the Mac, never on the machine's disk, so nothing run
// inside the machine reads or writes it.
export const document = new Document({
    address: 'core/machine/machine/README.md',
    kind: 'machine-record',
    root,
});

// value: a record as a step of the host or a proof hands it to be written: its id, name, image, system and when it was
// made, then what it holds beside them, each left out when it holds nothing.
export type Record = {
    readonly guest?: string;
    readonly completed?: string;
    readonly ephemeral?: boolean;
    readonly host_key?: string;
    readonly id: string;
    readonly image: string;
    readonly lockdown?: boolean;
    readonly made: string;
    readonly mounts?: readonly string[];
    readonly name: string;
    readonly network?: Networking;
    readonly operation?: string;
    readonly system: string;
    readonly word?: Word;
};

const encoder = new TextEncoder();

function filledOr(key: string, value: unknown, empty: boolean): object {
    return value === undefined || empty ? {} : { [key]: value };
}

// value: a record as the memory keeps it: its kind, then its fields in the oracle's order, the id before the name,
// each optional one left out when it holds nothing.
export function written(one: Record): Uint8Array {
    return encoder.encode(
        JSON.stringify({
            kind: document.kind,
            id: one.id,
            name: one.name,
            image: one.image,
            system: one.system,
            made: one.made,
            ...filledOr('guest', one.guest, one.guest === ''),
            ...filledOr('completed', one.completed, one.completed === ''),
            ...filledOr('ephemeral', one.ephemeral, one.ephemeral !== true),
            ...filledOr('lockdown', one.lockdown, false),
            ...filledOr('mounts', one.mounts, one.mounts?.length === 0),
            ...filledOr('network', one.network, false),
            ...filledOr('host_key', one.host_key, one.host_key === ''),
            ...filledOr('word', one.word, false),
            ...filledOr('operation', one.operation, one.operation === ''),
        }),
    );
}

// value: the store of the machines the engine made, kept: a reset never reaches it, since a machine Spwn made is
// known as such only by its record.
export const store = declare('machine.machines', kept, document);

// invariant: a rename changes the name on the record and leaves its key alone. Both still address the guest.
export function takenOn(shelf: Shelf): (context: Context, name: string) => Promise<boolean> {
    const book = open(store, document, shelf);
    return async (context, name) => {
        const [rows] = await book.list(context);
        return (
            guestNamed(
                rows.map((row) => row.document),
                name,
            ) !== undefined
        );
    };
}

// invariant: the creation of a machine the engine made, by its name or its id: its id, an `@`, then the digits of when
// its record was written, which a machine made again under the same name never shares and a rename keeps (plan
// amendment 202). This Mac, which no record makes, is `this-mac`, with no `@`; a word no record holds is no machine.
export function creationOf(shelf: Shelf): (context: Context, machine: string) => Promise<string> {
    const book = open(store, document, shelf);
    return async (context, machine) => {
        if (machine === thisMac) {
            return thisMacCreation;
        }
        const [rows] = await book.list(context);
        const found = rows
            .map((row) => row.document)
            .find((one) => one.name === machine || one.id === machine);
        if (found === undefined) {
            throw noMachine.of(machine);
        }
        return creationIn(found);
    };
}

// value: the creation a record says: its id, an `@`, then the digits of when it was made.
export function creationIn(one: Pick<Record, 'id' | 'made'>): string {
    return `${one.id}@${one.made.replaceAll(/[^0-9TZ]/gu, '')}`;
}

// invariant: a build guest's record names its base by digest, as `marked` writes it; an image's name holds no `@`.
export function building(one: Record): boolean {
    return one.image.includes('@');
}

// value: the system a record says its machine runs: a machine of an unread system counts as one running macOS.
export function systemOf(one: Record): string {
    return one.system === unread ? macOS : one.system;
}

// invariant: destructive upkeep and vault admission require an intact inventory, including incomplete creates.
export async function inventory(shelf: Shelf, context: Context) {
    const [rows, damaged] = await open(store, document, shelf).list(context);
    if (damaged.length > 0 || rows.some((row) => row.key !== row.document.id)) {
        throw new Error('The machine inventory is damaged.');
    }
    const names = new Set<string>();
    for (const { document: one } of rows) {
        const name = folded(one.name);
        if (!name || names.has(name) || names.has(one.id)) {
            throw new Error('The machine inventory is ambiguous.');
        }
        names.add(name);
        names.add(one.id);
    }
    return rows.map(({ document: one }) => ({
        guest: one.guest ?? '',
        completed: one.completed ?? '',
        id: one.id,
        name: one.name,
        made: one.made,
        image: one.image,
        bench: building(one) || one.ephemeral === true,
        ephemeral:
            one.ephemeral === true &&
            !building(one) &&
            one.system !== unread &&
            (one.operation ?? '') === '',
    }));
}

// invariant: no entry in this build can finish a previous build's interrupted verification.
export function verified(record: Record | undefined): void {
    if (record?.operation?.startsWith('rebuild:') === true) {
        throw unpinned.of(`${record.id}: unverified replacement`);
    }
}

// invariant: a machine is locked down as its image said when it was made, whatever that name holds since. Of a record
// written before the policy was kept on it, one bridged was locked down, and any other is as its image says now. A
// lockdown runs as root at every start, so the start of such a machine a paired device asked is refused before anything
// runs (PLAN-TS amendment 101).
export async function lockedFor(
    context: Context,
    name: string,
    was: Pick<Record, 'image' | 'lockdown' | 'network'>,
    locks: ((context: Context, image: string) => Promise<boolean>) | undefined,
): Promise<boolean> {
    const locked =
        was.lockdown ??
        (was.network === bridged || (locks !== undefined && (await locks(context, was.image))));
    if (locked && admittedFor(context) !== undefined) {
        throw rootRefused.of(
            `${name}: root is asked only on This Mac's own engine, never by a paired device`,
        );
    }
    return locked;
}

// value: whether a host key, its line `ssh-ed25519` then its key, is pinned in a record of the book.
export async function pinnedIn(
    context: Context,
    book: Book<Record>,
    line: string,
): Promise<boolean> {
    if (!hostKey.test(line)) {
        return false;
    }
    const listed = await book.list(context).catch(() => undefined);
    return listed?.[0].some((entry) => entry.document.host_key === line) === true;
}
