import {
    changed,
    noFile,
    noFolder,
    taken,
    tooLarge,
} from '../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../engine/system/contract/files.ts';
import { PastError } from '../../../../engine/system/contract/past.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { sourceChanged, tooBig } from '../../contract/big.ts';
import { cancelledCopy } from '../../contract/cancelled.ts';
import { badPath, exists } from '../../contract/modes.ts';
import { archived, entered } from '../domain/archive.ts';
import type { Entry } from '../domain/archive.ts';
import { mostCopied, mostEntries, pastBound, unbounded } from '../domain/copy.ts';
import { joined } from '../domain/mac.ts';
import { base, folderOf } from '../domain/paths.ts';
import { folderRights } from '../domain/rights.ts';
import type { Folder, Load } from './carried.ts';
import { kept, unless } from './halted.ts';
import { told } from './proving.ts';

const unseen: Seen = { sum: '', there: false };

export function is(error: unknown, mode: Mode): boolean {
    return failure(error)?.mode.code === mode.code;
}

// value: a path a copy refuses, for what it is about and why, said once: a refusal of the same kind it was refused with
// further in is told by its words and not by its sentence again, and one past the bound of a copy by its size.
export function misread(at: string, error: unknown): FailureError {
    const inner = failure(error);
    const past = inner?.unwrap();
    if (past instanceof PastError) {
        return pastBound(at, past.size);
    }
    const mode = [badPath, tooBig].find(({ code }) => code === inner?.mode.code);
    if (inner === undefined || inner !== error || mode === undefined) {
        return badPath.because(at, error);
    }
    const [about = '', ...rest] = inner.subject.split(': ');
    const own = at.endsWith(about) ? rest.join(': ') : inner.subject;
    const cause = inner.unwrap();
    const subject = own === '' ? at : `${at}: ${own}`;
    return cause === undefined ? mode.of(subject) : misread(subject, cause);
}

function absent(error: unknown): boolean {
    return is(error, noFile) || is(error, noFolder);
}

export async function isFolder(context: Context, files: Files, at: string): Promise<boolean> {
    try {
        await files.identity(context, at);
        return true;
    } catch {
        return false;
    }
}

// value: a file read of a folder, the folder said past the bound of a copy when that file takes it there.
async function within<T>(folder: string, reading: Promise<T>): Promise<T> {
    try {
        return await reading;
    } catch (error) {
        throw is(error, tooLarge) ? pastBound(folder) : error;
    }
}

// value: a file or a folder of the home, read through the door, which follows no link: a file as the parts of it, read
// as they are carried, whatever its size; a folder as the archive of the folders and files below it, held to the bounds of a copy.
export async function packed(context: Context, files: Files, at: string): Promise<Load> {
    if (!(await isFolder(context, files, at))) {
        const read = await files.stream(context, at, unbounded);
        const refused = (error: unknown): Error =>
            is(error, changed)
                ? sourceChanged.because(at, new Error('it was written while it was read'))
                : badPath.because(at, error);
        const { mode, size } = read;
        const parts = () => told(read.parts(), refused);
        return { folder: false, mode, name: base(at), parts, size, summed: () => true };
    }
    const entries: Entry[] = [];
    let size = 0;
    const walk = async (below: string): Promise<void> => {
        for (const name of await files.list(context, joined(at, below))) {
            const inner = joined(below, name);
            if (entries.length + 1 > mostEntries) {
                throw badPath.of(`${at}: past ${String(mostEntries)} files and folders`);
            }
            if (await isFolder(context, files, joined(at, inner))) {
                const mode = folderRights(await files.folderMode(context, joined(at, inner)));
                entries.push({ bytes: new Uint8Array(), folder: true, mode, name: inner });
                await walk(inner);
                continue;
            }
            const read = await within(
                at,
                files.read(context, joined(at, inner), mostCopied - size),
            );
            size += read.bytes.length;
            entries.push({ bytes: read.bytes, folder: false, mode: read.mode, name: inner });
        }
    };
    await walk('');
    return {
        bytes: archived(entries),
        entries: entries.length,
        folder: true,
        mode: folderRights(await files.folderMode(context, at)),
        name: base(at),
        size,
        summed: true,
    };
}

// invariant: an archive a machine made is judged whole before anything of it is written: every entry of it is a folder
// or a file under a clean path below it, and it holds no more than a copy is bounded to. It is then carried written
// again, the folder itself by its bits alone, so what lands is what was judged.
export function judged(name: string, archive: Uint8Array, held: boolean): Folder {
    const entries: Entry[] = [];
    let size = 0;
    let own = 0o755;
    const counted = (entry: Entry): void => {
        size += entry.bytes.length;
        if (size > mostCopied) {
            throw pastBound(name);
        }
        if (entries.push(entry) > mostEntries) {
            throw badPath.of(`past ${String(mostEntries)} files and folders`);
        }
    };
    entered(archive, {
        file: (at, bytes, mode) => {
            counted({ bytes, folder: false, mode, name: at });
        },
        folder: (at, mode) => {
            if (at === '.') {
                own = mode;
                return;
            }
            counted({ bytes: new Uint8Array(), folder: true, mode, name: at });
        },
    });
    return {
        bytes: archived(entries),
        entries: entries.length,
        folder: true,
        mode: own,
        name,
        size,
        summed: held,
    };
}

// value: the door of the home a copy writes through, in the context it is asked in.
export type Door = { readonly context: Context; readonly files: Files };

function uncancelled(context: Context): void {
    if (context.signal.aborted) {
        throw cancelledCopy.of('');
    }
}

// value: a file or a folder landed whole at a name: a file written over the one seen, or where none is when nothing
// was seen; a folder unpacked at a name nothing holds, the folder above it made first. An empty folder that is not open
// to all is made closed to all but its owner, never more open than the one read.
async function land(door: Door, at: string, carried: Load, seen: Seen): Promise<void> {
    const { context, files } = door;
    uncancelled(context);
    if (!carried.folder) {
        try {
            const parts = unless(context.signal, carried.parts());
            await files.pour(context, at, { mode: carried.mode, parts, seen });
        } catch (error) {
            throw is(error, changed) ? exists.of(at) : error;
        }
        return;
    }
    const above = folderOf(at);
    if (above !== '.') {
        await files.make(context, above);
    }
    if (carried.entries === 0) {
        await (carried.mode === 0o755 ? files.make(context, at) : files.private(context, at));
        return;
    }
    try {
        await files.unpack(context, carried.bytes, at, {
            entries: mostEntries,
            folder: carried.mode,
            most: mostCopied,
            mostEach: mostCopied,
            rights: true,
        });
    } catch (error) {
        throw is(error, taken) ? exists.of(at) : error;
    }
}

// value: what stands beside the destination taken away: what was replaced, once what came traded places with it, or
// what came, when the trade failed; a folder whole, a file only as it is read now.
async function gone(door: Door, at: string, folder: boolean): Promise<void> {
    const { context, files } = door;
    if (folder) {
        await files.erase(context, at);
        return;
    }
    const sum = await files.digest(context, at, unbounded);
    await files.remove(context, at, { sum, there: true });
}

function random(): string {
    return [...crypto.getRandomValues(new Uint8Array(8))]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

// value: why a name is no file the door reads, up to so many bytes; nothing when it is one.
async function unread(door: Door, at: string, most: number): Promise<unknown> {
    try {
        await door.files.stream(door.context, at, most);
        return undefined;
    } catch (error) {
        return error;
    }
}

// value: what is at the name a copy lands at: nothing, a folder, or a file.
export type Standing = 'file' | 'folder' | 'free';

// invariant: what is there is judged by reading alone, for a copy and for its plan, its bytes never read: with no
// `--overwrite` anything there refuses, and what is neither a folder nor a file the door reads refuses either way.
export async function standing(door: Door, at: string, overwrite: boolean): Promise<Standing> {
    const folder = await isFolder(door.context, door.files, at);
    const refused = await unread(door, at, overwrite ? unbounded : 0);
    if (!folder && refused !== undefined && absent(refused)) {
        return 'free';
    }
    if (!overwrite) {
        throw exists.of(at);
    }
    if (!folder && refused !== undefined) {
        throw refused instanceof Error ? refused : new Error('what is there could not be read');
    }
    return folder ? 'folder' : 'file';
}

// invariant: without `--overwrite`, nothing there is touched: a file lands only where no file was seen, and a folder
// lands whole at a name nothing holds, or nothing lands. With it, what is there, a file or a folder, is replaced
// whole: a file over a file is one write over the one seen; anything else lands whole beside it first, under a name
// of its own, then trades places with it in one step, and only then is the old one taken away, so a copy cut short
// leaves the old one whole where it was. One cancelled stops before that trade, and past it goes to its end. A file
// takes the name only once its parts are proved the ones it was said to hold, and one already there keeps its bits of
// permission.
export async function unpacked(
    door: Door,
    at: string,
    carried: Load,
    overwrite: boolean,
): Promise<void> {
    const { context, files } = door;
    const kind = await standing(door, at, overwrite);
    if (kind === 'free') {
        await land(door, at, carried, unseen);
        return;
    }
    if (kind === 'file' && !carried.folder) {
        const sum = await files.digest(context, at, unbounded);
        await land(door, at, carried, { sum, there: true });
        return;
    }
    const beside = joined(folderOf(at), `.${base(at)}.spwn-copy-${random()}`);
    await land(door, beside, carried, unseen);
    const ending = { context: kept(context), files };
    try {
        uncancelled(context);
        await files.exchange(context, beside, at);
    } catch (error) {
        await gone(ending, beside, carried.folder).catch(() => undefined);
        throw error;
    }
    await gone(ending, beside, kind === 'folder');
}
