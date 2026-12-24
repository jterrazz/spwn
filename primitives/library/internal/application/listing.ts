import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { File, Kind, Shown, Source, Tree } from '../../contract/documents.ts';
import type { ListInput } from '../../contract/inputs.ts';
import { noSource, unreadable } from '../../contract/modes.ts';
import { errNotExist } from '../../contract/ports.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { jobOf } from '../domain/job.ts';
import type { Job } from '../domain/job.ts';
import { kindOf, kinds } from '../domain/kind.ts';
import type { Kind as Of } from '../domain/kind.ts';
import { fileOf, references, summary } from '../domain/layout.ts';
import type { ListedEntry } from '../domain/layout.ts';
import { Name, named, resolved, shipped, yours } from '../domain/name.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { all, entriesOf, found, pinnedOf, sourced, textOf } from './reading.ts';
import type { Read, Unread } from './reading.ts';
import { shownSkills } from './skills.ts';

const decoder = new TextDecoder();

// invariant: only the store this build carries can supply proof. Copying a job never copies its verdict.
async function job(
    context: Context,
    one: Pick<Read, 'name' | 'tree'>,
    kind: Of,
    base: string,
): Promise<Job | undefined> {
    if (one.name !== shipped || kind.word !== 'machinefile') {
        return undefined;
    }
    const path = `${kind.folder}/${base}/job.yaml`;
    try {
        return jobOf(await one.tree.read(context, path));
    } catch (error) {
        if (error === errNotExist) {
            return undefined;
        }
        throw unreadable.because(path, error);
    }
}

// value: the human name of an entry: the one its own file says, or the one the store this build carries gives it; and
// those the store gives the checks of a plugin.
function titled(
    sources: Sources,
    one: Read,
    { base, kind, title }: ListedEntry,
): Pick<File, 'checks' | 'title'> {
    const given = one.name === shipped ? sources.titles : undefined;
    const name = title === '' ? given?.entries.get(`${kind.folder}/${base}`) : title;
    const checks = kind.folder === 'plugins' ? given?.checks.get(base) : undefined;
    return {
        ...(name === undefined ? {} : { title: name }),
        ...(checks === undefined ? {} : { checks }),
    };
}

async function kindsOf(
    sources: Sources,
    context: Context,
    one: Read,
    only: Of | undefined,
): Promise<Kind[]> {
    const [entries] = await entriesOf(context, one.tree, sources);
    const said: Kind[] = [];
    for (const each of kinds.filter((kind) => only === undefined || kind === only)) {
        const files: File[] = [];
        for (const entry of entries.filter((held) => held.kind === each)) {
            const card = await job(context, one, each, entry.base);
            files.push({
                name: new Name(sourced(one.name), entry.base).toString(),
                summary: entry.summary,
                ...titled(sources, one, entry),
                ...card?.listed,
            });
        }
        if (files.length > 0) {
            said.push({ kind: each.word, files });
        }
    }
    return said;
}

// invariant: a shared source whose files cannot be told is told apart, and refuses none of the others; yours and what
// ships refuse the read.
async function apart<Value>(
    one: Read,
    unread: Unread,
    reading: () => Promise<Value>,
): Promise<undefined | Value> {
    try {
        return await reading();
    } catch (error) {
        if (one.name === yours || one.name === shipped || !(error instanceof Error)) {
            throw error;
        }
        unread(one.name, error);
        return undefined;
    }
}

// invariant: a source that cannot be read is listed with why and no file, its failure handed to `unread`; the source
// asked by its name is refused instead.
export async function listed(
    sources: Sources,
    context: Context,
    input: ListInput,
    unread?: Unread,
): Promise<Tree> {
    const only = input.kind === '' ? undefined : kindOf(input.kind);
    const failed = new Map<string, Error>();
    const telling: Unread = (name, error) => {
        failed.set(name, error);
    };
    const told: Source[] = [];
    for (const one of await all(sources, context, telling)) {
        if (input.source === '' || one.name === input.source) {
            const held = await apart(
                one,
                telling,
                async () => await kindsOf(sources, context, one, only),
            );
            if (held !== undefined) {
                told.push({ source: one.name, kinds: held });
            }
        }
    }
    const refused = failed.get(input.source);
    if (refused !== undefined) {
        throw refused;
    }
    if (input.source !== '') {
        if (told.length === 0) {
            throw noSource.of(input.source);
        }
        return { sources: told };
    }
    for (const [name, error] of failed) {
        unread?.(name, error);
        told.push({ source: name, kinds: [], unread: error.message });
    }
    return { sources: told };
}

// value: whether a file of a source names the file of that name, a bare name read in the file's own source.
function namesIt(text: Uint8Array, from: string, name: Name): boolean {
    return references(text).some((reference) => {
        try {
            return resolved(named(reference), from).equals(name);
        } catch {
            return false;
        }
    });
}

async function usersIn(context: Context, one: Read, name: Name): Promise<readonly string[]> {
    const users: string[] = [];
    const [entries] = await read(context, one.tree);
    for (const other of entries) {
        const text = await textOf(context, one.tree, other, one.name);
        if (namesIt(text, sourced(one.name), name)) {
            users.push(new Name(sourced(one.name), other.base).toString());
        }
    }
    return users;
}

// value: the files of the Library that name a file, and the shared sources that could not be read for one.
async function usedBy(
    sources: Sources,
    context: Context,
    name: Name,
): Promise<Pick<Shown, 'unread' | 'usedBy'>> {
    const users: string[] = [];
    const failed: string[] = [];
    const telling: Unread = (source) => {
        failed.push(source);
    };
    for (const one of await all(sources, context, telling)) {
        users.push(
            ...((await apart(one, telling, async () => await usersIn(context, one, name))) ?? []),
        );
    }
    return { usedBy: users, ...(failed.length === 0 ? {} : { unread: failed }) };
}

export async function shownOf(sources: Sources, context: Context, written: string): Promise<Shown> {
    const { entry, name, raw } = await found(sources, context, written);
    const from = { name: name.listed(), tree: sources.shipped };
    const card = await job(context, from, entry.kind, entry.base);
    return {
        name: name.toString(),
        source: name.listed(),
        kind: entry.kind.word,
        path: name.isYours()
            ? sources.yours.where(fileOf(entry))
            : `@${name.source}/${fileOf(entry)}`,
        summary: summary(raw),
        names: references(raw),
        ...(await usedBy(sources, context, name)),
        text: decoder.decode(raw),
        ...(card === undefined ? {} : { start: card.start }),
        ...(await shownSkills(sources, context, raw, card?.skills ?? [])),
    };
}

async function walk(
    context: Context,
    tree: Filesystem,
    folder: string,
    files: Map<string, Uint8Array>,
): Promise<void> {
    for (const one of await tree.list(context, folder)) {
        const path = `${folder}/${one.name}`;
        if (one.folder) {
            await walk(context, tree, path, files);
        } else {
            files.set(path, await tree.read(context, path));
        }
    }
}

// invariant: an entry is read whole as its file and the folder beside it, each file through its source's tree: a
// folder that cannot be read, a link among them, fails the whole read, and nothing of it is answered. A file is
// answered as its bytes, and nothing of it ever runs; beside it, the commit a shared source's record holds and where the
// source comes from, none for the owner's files and what ships.
export async function entryOf(
    sources: Sources,
    context: Context,
    written: string,
): Promise<readonly [files: ReadonlyMap<string, Uint8Array>, commit: string, origin: string]> {
    const { entry, name, raw } = await found(sources, context, written);
    const [tree, commit, origin] = await pinnedOf(sources, context, name);
    const files = new Map([[fileOf(entry), raw]]);
    const folder = `${entry.kind.folder}/${entry.base}`;
    const held = await tree.stat(context, folder).catch((error: unknown): 'nothing' => {
        if (error === errNotExist) {
            return 'nothing';
        }
        throw unreadable.because(written, error);
    });
    try {
        if (held === 'folder') {
            await walk(context, tree, folder, files);
        } else if (held === 'file') {
            files.set(folder, await tree.read(context, folder));
        }
    } catch (error) {
        throw unreadable.because(written, error);
    }
    return [files, commit, origin];
}
