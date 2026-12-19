import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Made } from '../../contract/documents.ts';
import type { CopyInput, NewInput } from '../../contract/inputs.ts';
import { badName, exists, notYours, unreadable } from '../../contract/modes.ts';
import { kindOf, starter } from '../domain/kind.ts';
import { fileOf } from '../domain/layout.ts';
import type { Entry } from '../domain/layout.ts';
import { named } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { errExists } from './gateway/gateways.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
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

// invariant: a file of his is created where nothing stands, with no other file of his under that name in any kind.
async function create(sources: Sources, context: Context, writing: Writing): Promise<Made> {
    const { entry, name, text } = writing;
    const [entries] = await read(context, sources.yours.tree());
    if (entries.some((held) => held.base === name.base)) {
        throw exists.of(name.base);
    }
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

export async function copied(sources: Sources, context: Context, input: CopyInput): Promise<Made> {
    const { entry, name: from, raw } = await found(sources, context, input.name);
    const newName = input['new-name'];
    if (from.isYours() && newName === '') {
        throw exists.of(from.base);
    }
    const name = yoursNamed(newName === '' ? from.base : newName);
    return await create(sources, context, {
        entry: { base: name.base, kind: entry.kind },
        name,
        text: raw,
    });
}

export async function edited(sources: Sources, context: Context, written: string): Promise<Made> {
    const name = named(written);
    if (!name.isYours()) {
        throw notYours.of(written);
    }
    const { entry } = await found(sources, context, written);
    return { name: name.toString(), path: sources.yours.where(fileOf(entry)) };
}
