import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Mode } from '@spwn/core/kernel/failure/mode';

import type { Made } from '../../contract/documents.ts';
import type { CopyInput } from '../../contract/inputs.ts';
import { newDiskFull, newFolderGone, newFolderLocked } from '../../contract/making.ts';
import { badName, exists, notYours, unreadable } from '../../contract/modes.ts';
import { errNoFolder, errNotExist, ForeignError } from '../../contract/ports.ts';
import type { Laid } from '../../contract/ports.ts';
import { fileOf, foldered } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named, shipped } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { entryOf } from './entry.ts';
import { errExists } from './gateway/gateways.ts';
import type { Place, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { foreign, found, pinnedOf, readFailure } from './reading.ts';

// invariant: a file is written in yours, by a bare name, or in a folder he opened; a repository copied from an address
// and what ships are never written.
export async function placeOf(
    sources: Sources,
    context: Context,
    written: string,
): Promise<{ readonly name: Name; readonly place: Place }> {
    const name = named(written);
    const pinned = name.source === shipped ? undefined : await pinnedOf(sources, context, name);
    const place = pinned?.place;
    if (place === undefined) {
        throw badName.of(
            `${written}: a file is made in yours, by a bare name, or in a folder you opened`,
        );
    }
    return { name, place };
}

// value: what a new file says of its disk and of its folder, where a change of a file says another thing.
const unplaced = new Map<ForeignError['what'], Mode>([
    ['full', newDiskFull],
    ['locked', newFolderLocked],
]);

// value: a failure of a write in a folder: another file in the way, or what refused it.
function unwritten(name: Name, file: string, error: unknown): Error {
    if (error === errExists) {
        return exists.of(name.toString());
    }
    if (error === errNoFolder) {
        return newFolderGone.of(name.toString());
    }
    if (!(error instanceof ForeignError)) {
        return unreadable.because(file, error);
    }
    return (unplaced.get(error.what) ?? foreign[error.what]).because(name.toString(), error);
}

// value: a file of his to write: its name, where it lies, and its text.
export type Writing = {
    readonly data: Uint8Array;
    readonly entry: Entry;
    readonly name: Name;
    readonly place: Place;
};

// value: the names a folder of a kind holds, none when it is not made yet.
async function heldIn(context: Context, { entry, name, place }: Omit<Writing, 'data'>) {
    try {
        return await place.tree().list(context, entry.kind.folder);
    } catch (error) {
        if (error === errNotExist) {
            return [];
        }
        throw readFailure({ name: name.toString() }, error);
    }
}

// invariant: no other file of the place is under that name in any kind, nor under one a disk that ignores case takes for
// it, which no read of the place lists when its letters are no name of the Library.
export async function free(context: Context, writing: Omit<Writing, 'data'>): Promise<void> {
    const { entry, name, place } = writing;
    const [entries] = await read(context, place.tree());
    const names = new Set([
        `${entry.base}.yaml`,
        ...(entry.kind.word === foldered ? [entry.base] : []),
    ]);
    const held = await heldIn(context, writing);
    if (
        entries.some((one) => one.base === entry.base) ||
        held.some((one) => names.has(one.name.toLowerCase()))
    ) {
        throw exists.of(name.toString());
    }
}

// invariant: a file is made where its name is still free in every kind, and files are made one at a time, so two kinds
// asked at once never take one name.
async function laid(
    sources: Sources,
    context: Context,
    writing: Omit<Writing, 'data'>,
    write: () => Promise<void>,
): Promise<Made> {
    const { entry, name, place } = writing;
    const before = sources.turn.last;
    const turn = (async () => {
        await before?.catch(() => undefined);
        await free(context, writing);
        try {
            await write();
        } catch (error) {
            throw unwritten(name, fileOf(entry), error);
        }
    })();
    sources.turn.last = turn;
    await turn;
    return { name: name.toString(), path: place.where(fileOf(entry)) };
}

// invariant: a file of his is created where nothing stands.
export async function create(sources: Sources, context: Context, writing: Writing): Promise<Made> {
    const { data, entry, place } = writing;
    return await laid(sources, context, writing, async () => {
        await place.create(context, fileOf(entry), data);
    });
}

// value: the entry a copy makes: each file of the one it copies at the same place under the new name.
function renamed(files: ReadonlyMap<string, Uint8Array>, from: Entry, to: Entry): Laid {
    const [manifest, folder] = [fileOf(from), `${from.kind.folder}/${from.base}/`];
    const beside = from.inside === true ? undefined : files.get(manifest);
    return {
        ...(beside === undefined ? {} : { beside: { data: beside, name: fileOf(to) } }),
        files: new Map(
            [...files]
                .filter(([path]) => path.startsWith(folder))
                .map(([path, data]) => [path.slice(folder.length), data]),
        ),
        folder: `${to.kind.folder}/${to.base}`,
    };
}

// invariant: a copy is the whole entry, its manifest and every file beside it, read before anything is written: a link
// or a file that cannot be read stops it. It lands where nothing stands, and a copy cut short leaves nothing.
export async function copied(sources: Sources, context: Context, input: CopyInput): Promise<Made> {
    const { entry, name: from } = await found(sources, context, input.name);
    const newName = input['new-name'];
    if (from.isYours() && newName === '') {
        throw exists.of(from.base);
    }
    const { name, place } = await placeOf(sources, context, newName === '' ? from.base : newName);
    const to: Entry = { ...entry, base: name.base };
    const files = await entryOf(sources, context, input.name);
    const copy = renamed(files, entry, to);
    return await laid(sources, context, { entry: to, name, place }, async () => {
        await place.createEntry(context, copy);
    });
}

export async function edited(sources: Sources, context: Context, written: string): Promise<Made> {
    const { entry, name, pinned } = await found(sources, context, written);
    if (pinned.place === undefined) {
        throw notYours.of(written);
    }
    return { name: name.toString(), path: pinned.place.where(fileOf(entry)) };
}
