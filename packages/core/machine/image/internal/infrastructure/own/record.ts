import { marshal } from '../../../../../kernel/call/json.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { declare, kept as keeps } from '../../../../../kernel/record/record.ts';
import {
    bool,
    Document,
    enumOf,
    label,
    nonEmpty,
    object,
    optional,
    pattern,
    required,
    string,
} from '../../../../../kernel/schema/schema.ts';
import { occupied } from '../../../contract/modes.ts';
import type { Held } from '../../domain/image.ts';

// value: what the engine keeps of an image it fetched or built, in its own memory: its name, the source it was fetched
// from, or the base it was built from, pinned by digest, and when; for an image built here, the Machinefile it was
// built from, the digest of that file as it was read, and the system its guest runs. The mark `foreign` stands until a
// sure reading finds the guest of the kept identity again. Go names it `Record`, which here
// would hide the language's own.
export type ImageRecord = {
    readonly foreign?: boolean;
    readonly guest?: string;
    readonly fetched: string;
    readonly machinefile?: string;
    readonly name: string;
    readonly recipe?: string;
    readonly sealed?: boolean;
    readonly source: string;
    readonly system?: 'linux' | 'macos';
};

const nameType = string(
    pattern('^[a-z0-9][a-z0-9.-]{0,62}$', 'small letters, digits, dots and dashes'),
);
const recipeType = string(pattern('^sha256:[0-9a-f]{64}$', 'sha256: then sixty-four small hex'));
const systemType = enumOf({ says: 'macOS', value: 'macos' }, { says: 'Linux', value: 'linux' });

const fields = {
    name: required(nameType, 'the name of the image, the key of its record', label),
    source: required(
        string(nonEmpty()),
        'where it was fetched from, or the base it was built from, pinned by its digest',
        label,
    ),
    guest: optional(
        string(nonEmpty()),
        'identity of the guest once its fetch or its build ended',
        label,
    ),
    foreign: optional(
        bool(),
        'the guest found under this name is not the one Spwn made, so no update ever replaces it',
        label,
    ),
    fetched: required(
        string(),
        'when it was fetched or built, in UTC; empty while its fetch or its build runs',
        label,
    ),
    machinefile: optional(
        string(nonEmpty()),
        'the Machinefile it was built from, by its Library name or its path in the project; none for an image fetched',
        label,
    ),
    recipe: optional(
        recipeType,
        'the digest of that Machinefile, its chain resolved, as the build read it',
        label,
    ),
    sealed: optional(
        bool(),
        'a guest made from it refused the public password of its base; none for an image built before builds read it back, or running macOS',
        label,
    ),
    system: optional(
        systemType,
        'the system its guest runs, as the hypervisor wrote it; none for an image fetched, whose system this build names',
        label,
    ),
};

export const document = new Document<ImageRecord>({
    address: 'packages/core/machine/image/README.md',
    kind: 'image-record',
    root: object('an image record', 'One image the engine of this Mac fetched or built.', fields),
});

// value: a record as the memory keeps it: its kind, then its fields, each optional one left out when empty.
export function written(kept: ImageRecord): Uint8Array {
    const { guest = '', machinefile = '', recipe = '', system } = kept;
    return new TextEncoder().encode(
        marshal({
            kind: document.kind,
            name: kept.name,
            source: kept.source,
            ...(guest === '' ? {} : { guest }),
            ...(kept.foreign === true ? { foreign: true } : {}),
            fetched: kept.fetched,
            ...(machinefile === '' ? {} : { machinefile }),
            ...(recipe === '' ? {} : { recipe }),
            ...(kept.sealed === true ? { sealed: true } : {}),
            ...(system === undefined ? {} : { system }),
        }),
    );
}

// value: the store of the images the engine fetched, kept: a reset never reaches it, since an image is known as the
// engine's only by its record.
export const store = declare('machine.images', keeps, document);

// value: what this Mac holds of an image, as its record says it.
export function heldOf(kept: ImageRecord): Held {
    const { machinefile = '', sealed = false, system } = kept;
    return {
        ...(machinefile !== '' && system === 'linux' && !sealed && { open: true }),
        fetched: kept.fetched,
        machinefile,
        recipe: kept.recipe ?? '',
        source: kept.source,
        system: system ?? '',
    };
}

// value: what an image holds when nothing is held.
export const noneHeld: Held = { fetched: '', machinefile: '', recipe: '', source: '', system: '' };

// value: the time of a clock in UTC, as Go's `time.RFC3339` writes it, to the second.
export function stamped(at: Date): string {
    return at.toISOString().replace(/\.\d{3}Z$/u, 'Z');
}

// invariant: the name may have been claimed since inventory was read. Only a new record can be ours to undo. A copy made
// beside an image is kept under its own guest's name and names the image it replaces, so it is never read as an image.
// It proves no guest: one found there later with no identity kept may be anyone's.
export async function reserve(
    context: Context,
    book: Book<ImageRecord>,
    guest: string,
    record: ImageRecord,
): Promise<void> {
    if (!(await book.insert(context, guest, written(record)))) {
        throw occupied.of(guest);
    }
}

// invariant: the record of a make that failed goes with its guest. One whose guest could not be removed is kept with no
// end, so it is no image, and with the identity of that guest, so its own delete takes it; an empty identity leaves it
// as it was reserved, which proves nothing, so a person is asked before that guest goes.
export async function dropped(
    context: Context,
    book: Book<ImageRecord>,
    at: string,
    stands: string | undefined,
): Promise<void> {
    if (stands === undefined) {
        await book.delete(context, at);
        return;
    }
    await book.amend(context, at, (was) => {
        if (was === undefined) {
            throw new Error(`The record of ${at} is gone.`);
        }
        return written({ ...was, fetched: '', guest: stands });
    });
}
