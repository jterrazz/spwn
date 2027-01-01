import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Removed } from '../../contract/documents.ts';
import { notFollowed, unkept } from '../../contract/modes.ts';
import { fileOf, references } from '../domain/layout.ts';
import { Name } from '../domain/name.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { all, sourced, textOf } from './reading.ts';
import { isOpened } from './recorded.ts';
import { followedBy } from './sources.ts';

// value: the files of yours and of the folders he opened that name a file of a source; a folder that cannot be read
// names none.
async function pointing(
    sources: Sources,
    context: Context,
    name: string,
): Promise<readonly string[]> {
    const pointed: string[] = [];
    for (const one of await all(sources, context, () => undefined, isOpened)) {
        if (one.place === undefined || one.name === name) {
            continue;
        }
        const [entries] = await read(context, one.tree);
        for (const entry of entries.filter((each) => each.unread !== true)) {
            const raw = await textOf(context, one.tree, entry, fileOf(entry));
            if (references(raw).some((reference) => reference.startsWith(`@${name}/`))) {
                pointed.push(new Name(sourced(one.name), entry.base).toString());
            }
        }
    }
    return pointed;
}

export async function removed(sources: Sources, context: Context, name: string): Promise<Removed> {
    const followed = await followedBy(sources, context, name);
    if (followed === undefined) {
        throw notFollowed.of(name);
    }
    const pointed = await pointing(sources, context, name);
    const machines = (await sources.followers?.(context, name)) ?? [];
    try {
        await sources.followed.forget(context, name);
    } catch (error) {
        throw unkept.because(name, error);
    }
    return { name, pointed, machines };
}
