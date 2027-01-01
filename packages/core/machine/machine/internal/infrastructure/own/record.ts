import { askedElsewhere } from '../../../../../engine/device/contract/presented.ts';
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
import { inventoryOf, unread } from '../../domain/inventory.ts';
import type { Claim } from '../../domain/inventory.ts';
import { macOS } from '../../domain/machine.ts';
import { guestNamed } from '../../domain/name.ts';
import { bridged, nat } from '../../domain/network.ts';
import type { Networking } from '../../domain/network.ts';
import type { Word } from '../../domain/upheld.ts';

export { building, unread } from '../../domain/inventory.ts';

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
    by: optional(
        filled,
        'the creation of the machine that made it, which never changes; its owner made it when left out',
        label,
    ),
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
    host_key_due: optional(
        bool(),
        'whether its first start still has to make its own host key, in place of the one of its image; left out once its key is pinned, and for a machine made before Spwn did so',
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
    address: 'packages/core/machine/machine/README.md',
    kind: 'machine-record',
    root,
});

// value: a record as a step of the host or a proof hands it to be written: its id, name, image, system and when it was
// made, then what it holds beside them, each left out when it holds nothing.
export type Record = Claim & {
    readonly host_key?: string;
    readonly host_key_due?: boolean;
    readonly lockdown?: boolean;
    readonly mounts?: readonly string[];
    readonly network?: Networking;
    readonly word?: Word;
};

const encoder = new TextEncoder();

function filledOr(key: string, value: unknown, empty: boolean): object {
    return value === undefined || empty ? {} : { [key]: value };
}

// value: a record as the memory keeps it: its kind, then its fields in one order, the id before the name,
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
            ...filledOr('by', one.by, one.by === ''),
            ...filledOr('completed', one.completed, one.completed === ''),
            ...filledOr('ephemeral', one.ephemeral, one.ephemeral !== true),
            ...filledOr('lockdown', one.lockdown, false),
            ...filledOr('mounts', one.mounts, one.mounts?.length === 0),
            ...filledOr('network', one.network, false),
            ...filledOr('host_key', one.host_key, one.host_key === ''),
            ...filledOr('host_key_due', one.host_key_due, one.host_key_due !== true),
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
// its record was written, which a machine made again under the same name never shares and a rename keeps. This Mac,
// which no record makes, is `this-mac`, with no `@`; a word no record holds is no machine.
export function creationOf(shelf: Shelf): (context: Context, machine: string) => Promise<string> {
    const find = madeBy(shelf);
    return async (context, machine) => {
        if (machine === thisMac) {
            return thisMacCreation;
        }
        const found = await find(context, machine);
        if (found === undefined) {
            throw noMachine.of(machine);
        }
        return found.creation;
    };
}

// value: a machine as the memory knows it: its creation, the identity of the disk it was made with, empty when its
// record kept none, its id and its name.
type Made = {
    readonly creation: string;
    readonly disk: string;
    readonly id: string;
    readonly name: string;
};

// value: the machine of a name or an id, none when no record that can be read holds it.
export function madeBy(
    shelf: Shelf,
): (context: Context, machine: string) => Promise<Made | undefined> {
    const book = open(store, document, shelf);
    return async (context, machine) => {
        const [rows] = await book.list(context);
        const found = guestNamed(
            rows.map((row) => row.document),
            machine,
        );
        return (
            found && {
                creation: creationIn(found),
                disk: found.guest ?? '',
                id: found.id,
                name: found.name,
            }
        );
    };
}

// value: the creation a record says: its id, an `@`, then the digits of when it was made.
export function creationIn(one: Pick<Record, 'id' | 'made'>): string {
    return `${one.id}@${one.made.replaceAll(/[^0-9TZ]/gu, '')}`;
}

// value: the system a record says its machine runs: a machine of an unread system counts as one running macOS.
export function systemOf(one: Record): string {
    return one.system === unread ? macOS : one.system;
}

// invariant: destructive upkeep and vault admission require an intact inventory, incomplete creates among it.
export async function inventory(shelf: Shelf, context: Context) {
    const [rows, damaged] = await open(store, document, shelf).list(context);
    if (damaged.length > 0 || rows.some((row) => row.key !== row.document.id)) {
        throw new Error('The machine inventory is damaged.');
    }
    return inventoryOf(rows.map(({ document: one }) => one));
}

// invariant: no entry in this build can finish a previous build's interrupted verification.
export function verified(record: Record | undefined): void {
    if (record?.operation?.startsWith('rebuild:') === true) {
        throw unpinned.of(`${record.id}: unverified replacement`);
    }
}

// value: the host key pinned for a machine, as its record holds it, empty when none is.
export async function hostKeyOf(
    context: Context,
    book: Book<Record>,
    name: string,
): Promise<string> {
    const [one] = await book.get(context, name);
    verified(one);
    return one?.host_key ?? '';
}

// invariant: a machine is locked down as its image said when it was made, whatever that name holds since. Of a record
// written before the policy was kept on it, one bridged was locked down, and any other is as its image says now. A
// lockdown runs as root at every start, so one a paired device asks is refused before anything runs.
export async function lockedFor(
    context: Context,
    name: string,
    was: Pick<Record, 'image' | 'lockdown' | 'network'>,
    locks: ((context: Context, image: string) => Promise<boolean>) | undefined,
): Promise<boolean> {
    const locked =
        was.lockdown ??
        (was.network === bridged || (locks !== undefined && (await locks(context, was.image))));
    if (locked && askedElsewhere(context)) {
        throw rootRefused.of(
            `${name}: root is asked only on This Mac's own engine, never by a paired device`,
        );
    }
    return locked;
}
