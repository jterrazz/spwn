import { changed, noFile, noFolder, taken } from '../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { badPath, exists } from '../../contract/modes.ts';
import { archived, entered } from '../domain/archive.ts';
import type { Entry } from '../domain/archive.ts';
import { mostCopied, mostEntries } from '../domain/copy.ts';
import { joined } from '../domain/mac.ts';
import { base, folderOf } from '../domain/paths.ts';

// value: what a copy carries: a file, its bytes, or a folder, the archive of the folders and files it holds, each by
// a clean path below it; the name it was read by, and the bytes its files hold.
export type Load = {
    readonly bytes: Uint8Array;
    readonly folder: boolean;
    readonly name: string;
    readonly size: number;
};

const unseen: Seen = { sum: '', there: false };

export function is(error: unknown, mode: Mode): boolean {
    return failure(error)?.mode.code === mode.code;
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

// value: a file or a folder of the home, read through the door, which follows no link: a folder as the archive of the
// folders and files below it, held to the bounds of a copy.
export async function packed(context: Context, files: Files, at: string): Promise<Load> {
    if (!(await isFolder(context, files, at))) {
        const read = await files.read(context, at, mostCopied);
        return { bytes: read.bytes, folder: false, name: base(at), size: read.bytes.length };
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
                entries.push({ bytes: new Uint8Array(), folder: true, name: inner });
                await walk(inner);
                continue;
            }
            const read = await files.read(context, joined(at, inner), mostCopied - size);
            size += read.bytes.length;
            entries.push({ bytes: read.bytes, folder: false, name: inner });
        }
    };
    await walk('');
    return { bytes: archived(entries), folder: true, name: base(at), size };
}

// value: the bytes the files of an archive hold, once every entry of it is a folder or a file under a clean path
// below it, and it holds no more than a copy is bounded to.
export function held(archive: Uint8Array): number {
    let size = 0;
    let entries = 0;
    const counted = (): void => {
        entries += 1;
        if (entries > mostEntries) {
            throw badPath.of(`past ${String(mostEntries)} files and folders`);
        }
    };
    entered(archive, {
        file: (_name, bytes) => {
            counted();
            size += bytes.length;
            if (size > mostCopied) {
                throw badPath.of(`past ${String(mostCopied / 1024 / 1024)} MB`);
            }
        },
        folder: counted,
    });
    return size;
}

// value: an archive written again as the door unpacks one: each entry under its clean path below the folder, the
// folder itself left out, and how many entries it holds.
function repacked(archive: Uint8Array): [Uint8Array, number] {
    const entries: Entry[] = [];
    entered(archive, {
        file: (name, bytes) => {
            entries.push({ bytes, folder: false, name });
        },
        folder: (name) => {
            entries.push({ bytes: new Uint8Array(), folder: true, name });
        },
    });
    return [archived(entries), entries.length];
}

// value: the door of the home a copy writes through, in the context it is asked in.
export type Door = { readonly context: Context; readonly files: Files };

// value: a file or a folder landed whole at a name: a file written over the one seen, or where none is when nothing
// was seen; a folder unpacked at a name nothing holds, the folder above it made first.
async function land(door: Door, at: string, carried: Load, seen: Seen): Promise<void> {
    const { context, files } = door;
    if (!carried.folder) {
        try {
            await files.write(context, at, { data: carried.bytes, mode: 0o600, seen });
        } catch (error) {
            throw is(error, changed) ? exists.of(at) : error;
        }
        return;
    }
    const above = folderOf(at);
    if (above !== '.') {
        await files.make(context, above);
    }
    const [archive, entries] = repacked(carried.bytes);
    if (entries === 0) {
        await files.make(context, at);
        return;
    }
    try {
        await files.unpack(context, archive, at, {
            entries: mostEntries,
            most: mostCopied,
            mostEach: mostCopied,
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
    const read = await files.read(context, at, mostCopied);
    await files.remove(context, at, read.seen);
}

function random(): string {
    return [...crypto.getRandomValues(new Uint8Array(8))]
        .map((byte) => byte.toString(16).padStart(2, '0'))
        .join('');
}

async function there(
    context: Context,
    files: Files,
    at: string,
): Promise<{ readonly error?: unknown; readonly seen: Seen }> {
    try {
        const read = await files.read(context, at, mostCopied);
        return { seen: read.seen };
    } catch (error) {
        return { error, seen: unseen };
    }
}

// value: what is at the name a copy lands at: nothing, a folder, or a file as it was seen.
export type Standing = { readonly kind: 'file' | 'folder' | 'free'; readonly seen: Seen };

// invariant: what is there is judged by reading alone, for a copy and for its plan: with no `--overwrite` anything
// there refuses, and what is neither a folder nor a file the door reads refuses either way.
export async function standing(door: Door, at: string, overwrite: boolean): Promise<Standing> {
    const { context, files } = door;
    const folder = await isFolder(context, files, at);
    const found = await there(context, files, at);
    if (!folder && found.error !== undefined && absent(found.error)) {
        return { kind: 'free', seen: unseen };
    }
    if (!overwrite) {
        throw exists.of(at);
    }
    if (!folder && found.error !== undefined) {
        throw found.error instanceof Error
            ? found.error
            : new Error('what is there could not be read');
    }
    return { kind: folder ? 'folder' : 'file', seen: found.seen };
}

// invariant: without `--overwrite`, nothing there is touched: a file lands only where no file was seen, and a folder
// lands whole at a name nothing holds, or nothing lands. With it, what is there, a file or a folder, is replaced
// whole: a file over a file is one write over the one seen; anything else lands whole beside it first, under a name
// of its own, then trades places with it in one step, and only then is the old one taken away, so a copy cut short
// leaves the old one whole where it was. An archive is judged whole before the first write, so a folder that holds a
// link writes nothing.
export async function unpacked(
    door: Door,
    at: string,
    carried: Load,
    overwrite: boolean,
): Promise<void> {
    const { context, files } = door;
    if (carried.folder) {
        held(carried.bytes);
    }
    const { kind, seen } = await standing(door, at, overwrite);
    const folder = kind === 'folder';
    if (kind === 'free' || (!folder && !carried.folder)) {
        await land(door, at, carried, seen);
        return;
    }
    const beside = joined(folderOf(at), `.${base(at)}.spwn-copy-${random()}`);
    await land(door, beside, carried, unseen);
    try {
        await files.exchange(context, beside, at);
    } catch (error) {
        await gone(door, beside, carried.folder).catch(() => undefined);
        throw error;
    }
    await gone(door, beside, folder);
}
