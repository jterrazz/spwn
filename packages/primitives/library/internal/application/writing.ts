import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Made } from '../../contract/documents.ts';
import type { CopyInput, NewInput } from '../../contract/inputs.ts';
import { badName, exists, folderForeign, notYours, unreadable } from '../../contract/modes.ts';
import { ForeignError } from '../../contract/ports.ts';
import type { Laid } from '../../contract/ports.ts';
import { kindOf, starter } from '../domain/kind.ts';
import { fileOf } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named, shipped } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { entryOf } from './entry.ts';
import { errExists } from './gateway/gateways.ts';
import type { Place, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { found, pinnedOf } from './reading.ts';

// invariant: a file is written in yours, by a bare name, or in a folder he opened; a repository copied from an address
// and what ships are never written.
async function placeOf(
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

// value: a failure of a write in a folder: another file in the way, or what refused it.
function unwritten(name: Name, file: string, error: unknown): Error {
    if (error === errExists) {
        return exists.of(name.toString());
    }
    return error instanceof ForeignError
        ? folderForeign.because(name.toString(), error)
        : unreadable.because(file, error);
}

// value: a file of his to write: its name, where it lies, and its text.
type Writing = {
    readonly entry: Entry;
    readonly name: Name;
    readonly place: Place;
    readonly text: Uint8Array;
};

// invariant: no other file of the place is under that name in any kind.
async function free(
    context: Context,
    { entry, name, place }: Omit<Writing, 'text'>,
): Promise<void> {
    const [entries] = await read(context, place.tree());
    if (entries.some((held) => held.base === entry.base)) {
        throw exists.of(name.toString());
    }
}

// invariant: a file of his is created where nothing stands.
async function create(context: Context, writing: Writing): Promise<Made> {
    const { entry, name, place, text } = writing;
    await free(context, writing);
    try {
        await place.create(context, fileOf(entry), text);
    } catch (error) {
        throw unwritten(name, fileOf(entry), error);
    }
    return { name: name.toString(), path: place.where(fileOf(entry)) };
}

export async function made(sources: Sources, context: Context, input: NewInput): Promise<Made> {
    const kind = kindOf(input.kind);
    const { name, place } = await placeOf(sources, context, input.name);
    return await create(context, {
        entry: { base: name.base, kind },
        name,
        place,
        text: starter(kind),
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
    const [files] = await entryOf(sources, context, input.name);
    const laid = renamed(files, entry, to);
    await free(context, { entry: to, name, place });
    try {
        await place.createEntry(context, laid);
    } catch (error) {
        throw unwritten(name, fileOf(to), error);
    }
    return { name: name.toString(), path: place.where(fileOf(to)) };
}

export async function edited(sources: Sources, context: Context, written: string): Promise<Made> {
    const { entry, name, pinned } = await found(sources, context, written);
    if (pinned.place === undefined) {
        throw notYours.of(written);
    }
    return { name: name.toString(), path: pinned.place.where(fileOf(entry)) };
}
