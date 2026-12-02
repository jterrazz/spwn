import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { damaged, declare, kept, open } from '../../../../kernel/record/record.ts';
import type { Book as Kept, Shelf } from '../../../../kernel/record/record.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import type { Row } from '../../../device/contract/device.ts';
import { triedDocument } from '../../contract/findings.ts';
import type { Need } from '../../contract/findings.ts';
import { link, tried as said, unread } from '../domain/rank.ts';
import type { Book } from './gateway/book.ts';

type Tried = { readonly frames: string };

// value: the store of what each device tried, which the engine hands the memory with every store a brick declares.
export const store = declare('findings.tried', kept, triedDocument);

// value: the most frames one record counts; past it the count stays there.
const most = 999_999_999_999_999_999n;

const encoder = new TextEncoder();

function bookOf(shelf: (() => Shelf | undefined) | undefined): Kept<Tried> | undefined {
    const opened = shelf?.();
    return opened === undefined ? undefined : open(store, triedDocument, opened);
}

function count(current: Tried | undefined, found: boolean): bigint {
    if (!found || current === undefined || !/^\d+$/u.test(current.frames)) {
        return 0n;
    }
    return BigInt(current.frames);
}

// invariant: what a device tried is kept in the memory under its key's fingerprint, never under a name: a restart
// keeps the count, a name the book gives another key later inherits none of it, and the same key paired again finds
// its own. A count that cannot be written is lost; the frame was refused all the same.
export async function triedBy(
    context: Context,
    shelf: (() => Shelf | undefined) | undefined,
    device: Row,
): Promise<void> {
    const book = bookOf(shelf);
    if (book === undefined || device.fingerprint === '') {
        return;
    }
    await book
        .amend(context, device.fingerprint, (current, found) => {
            const next = count(current, found) + 1n;
            const frames = (next < most ? next : most).toString();
            return encoder.encode(JSON.stringify({ frames, kind: triedDocument.kind }));
        })
        .catch(() => undefined);
}

// invariant: each device the book still lets in that tried what is not its own is one need of this Mac, in the order
// the book lists them, said by the name the book gives its key now; a key the book no longer holds is not said, and
// keeps its count. It is answered at this Mac alone: a Mac that asks over the link is never told which devices this
// Mac lets in. A store or a book that cannot be read is a need, never a silence.
export async function intruded(
    context: Context,
    shelf: (() => Shelf | undefined) | undefined,
    devices: Book | undefined,
): Promise<readonly Need[]> {
    const book = bookOf(shelf);
    if (admittedFor(context) !== undefined || book === undefined || devices === undefined) {
        return [];
    }
    let listed: Awaited<ReturnType<typeof book.list>>;
    try {
        listed = await book.list(context);
    } catch (error) {
        return [unread(thisMac, link, error)];
    }
    const [entries, broken] = listed;
    const needs = broken.map((key) => unread(thisMac, link, damaged.of(`${store.name}/${key}`)));
    if (entries.length === 0) {
        return needs;
    }
    let lets: Awaited<ReturnType<Book['devices']>>;
    try {
        lets = await devices.devices(context);
    } catch (error) {
        return [...needs, unread(thisMac, link, error)];
    }
    for (const device of lets) {
        const entry = entries.find((one) => one.key === device.fingerprint);
        if (entry !== undefined) {
            needs.push(said(device.name, entry.document.frames));
        }
    }
    return needs;
}
