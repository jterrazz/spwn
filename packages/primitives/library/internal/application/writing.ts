import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Made } from '../../contract/documents.ts';
import type { CopyInput, NewInput } from '../../contract/inputs.ts';
import { badName, exists, notYours, unreadable } from '../../contract/modes.ts';
import type { Laid } from '../../contract/ports.ts';
import { kindOf, starter } from '../domain/kind.ts';
import { fileOf } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { errExists } from './gateway/gateways.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { entryOf } from './listing.ts';
import { found } from './reading.ts';

function yoursNamed(written: string): Name {
    const name = named(written);
    if (!name.isYours()) {
        throw badName.of(`${written}: a file of yours has a bare name`);
    }
    return name;
}

// value: a file of his to write: its name, where it lies, and its text.
type Writing = { readonly entry: Entry; readonly name: Name; readonly text: Uint8Array };

// invariant: no other file of his is under that name in any kind.
async function free(sources: Sources, context: Context, entry: Entry): Promise<void> {
    const [entries] = await read(context, sources.yours.tree());
    if (entries.some((held) => held.base === entry.base)) {
        throw exists.of(entry.base);
    }
}

// invariant: a file of his is created where nothing stands.
async function create(sources: Sources, context: Context, writing: Writing): Promise<Made> {
    const { entry, name, text } = writing;
    await free(sources, context, entry);
    try {
        await sources.yours.create(context, fileOf(entry), text);
    } catch (error) {
        throw error === errExists ? exists.of(name.base) : unreadable.because(fileOf(entry), error);
    }
    return { name: name.toString(), path: sources.yours.where(fileOf(entry)) };
}

export async function made(sources: Sources, context: Context, input: NewInput): Promise<Made> {
    const kind = kindOf(input.kind);
    const name = yoursNamed(input.name);
    return await create(sources, context, {
        entry: { base: name.base, kind },
        name,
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
    const name = yoursNamed(newName === '' ? from.base : newName);
    const to: Entry = { ...entry, base: name.base };
    const [files] = await entryOf(sources, context, input.name);
    const laid = renamed(files, entry, to);
    await free(sources, context, to);
    try {
        await sources.yours.createEntry(context, laid);
    } catch (error) {
        throw error === errExists ? exists.of(name.base) : unreadable.because(fileOf(to), error);
    }
    return { name: name.toString(), path: sources.yours.where(fileOf(to)) };
}

export async function edited(sources: Sources, context: Context, written: string): Promise<Made> {
    const name = named(written);
    if (!name.isYours()) {
        throw notYours.of(written);
    }
    const { entry } = await found(sources, context, written);
    return { name: name.toString(), path: sources.yours.where(fileOf(entry)) };
}
