import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { File, Kind, Shown, Source, Tree } from '../../contract/documents.ts';
import type { ListInput } from '../../contract/inputs.ts';
import { noSource } from '../../contract/modes.ts';
import { errNotExist } from '../../contract/ports.ts';
import { jobOf } from '../domain/job.ts';
import type { Job } from '../domain/job.ts';
import { kindOf, kinds } from '../domain/kind.ts';
import type { Kind as Of } from '../domain/kind.ts';
import { fileOf, references, said, summary } from '../domain/layout.ts';
import type { Fault, ListedEntry } from '../domain/layout.ts';
import { Name, named, resolved, shipped, yours } from '../domain/name.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { all, entriesOf, found, readFailure, sourced, textOf } from './reading.ts';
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
        throw readFailure({ name: path }, error);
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

// value: when a file was last written; none when nothing tells it, and its own fault says why it cannot be read.
async function writtenOf(
    context: Context,
    one: Read,
    entry: ListedEntry,
): Promise<string | undefined> {
    try {
        return await one.place?.written(context, fileOf(entry));
    } catch {
        return undefined;
    }
}

// value: what is wrong in a source beside the files it lists.
function besides(entries: readonly ListedEntry[], faults: readonly Fault[]): readonly string[] {
    const ofFiles = new Set(
        entries.flatMap((entry) => [
            ...entry.faults,
            ...entry.faults.map((says) => said({ file: fileOf(entry), says })),
        ]),
    );
    return faults.map((fault) => said(fault)).filter((says) => !ofFiles.has(says));
}

// value: the name a folder opened under the next free one would have had, when a file of it still calls it so.
function expectedBy(source: string, entries: readonly ListedEntry[]): string | undefined {
    const first = source.replace(/-\d+$/u, '');
    const calls = entries.some(({ names }) => names.some((name) => name.startsWith(`@${first}/`)));
    return first !== source && calls ? first : undefined;
}

async function sourceOf(
    sources: Sources,
    context: Context,
    one: Read,
    only: Of | undefined,
): Promise<Source> {
    const [entries, faults] = await entriesOf(context, one.tree, sources);
    const told: Kind[] = [];
    for (const each of kinds.filter((kind) => only === undefined || kind === only)) {
        const files: File[] = [];
        for (const entry of entries.filter((held) => held.kind === each)) {
            const card = await job(context, one, each, entry.base);
            const written = await writtenOf(context, one, entry);
            files.push({
                name: new Name(sourced(one.name), entry.base).toString(),
                summary: entry.summary,
                ...titled(sources, one, entry),
                ...card?.listed,
                ...(entry.faults.length === 0 ? {} : { faults: entry.faults }),
                ...(written === undefined ? {} : { written }),
            });
        }
        if (files.length > 0) {
            told.push({ kind: each.word, files });
        }
    }
    const wrong = one.place === undefined ? [] : besides(entries, faults);
    const expects = one.place === undefined ? undefined : expectedBy(one.name, entries);
    return {
        source: one.name,
        kinds: told,
        writable: one.place !== undefined,
        ...(one.place === undefined ? {} : { path: one.place.where('.') }),
        ...(wrong.length === 0 ? {} : { faults: wrong }),
        ...(expects === undefined ? {} : { expects }),
    };
}

// invariant: a shared source whose files cannot be told is told apart, and refuses none of the others; yours and what
// ships refuse the read.
export async function apart<Value>(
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
        unread(one.name, error, one.place?.where('.'));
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
    const failed = new Map<string, readonly [error: Error, path: string | undefined]>();
    const telling: Unread = (name, error, path) => {
        failed.set(name, [error, path]);
    };
    const told: Source[] = [];
    for (const one of await all(sources, context, telling)) {
        if (input.source === '' || one.name === input.source) {
            const held = await apart(
                one,
                telling,
                async () => await sourceOf(sources, context, one, only),
            );
            if (held !== undefined) {
                told.push(held);
            }
        }
    }
    const refused = failed.get(input.source);
    if (refused !== undefined) {
        throw refused[0];
    }
    if (input.source !== '') {
        if (told.length === 0) {
            throw noSource.of(input.source);
        }
        return { sources: told };
    }
    for (const [name, [error, path]] of failed) {
        unread?.(name, error, path);
        told.push({
            source: name,
            kinds: [],
            unread: error.message,
            writable: false,
            ...(path === undefined ? {} : { path }),
        });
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
    for (const other of entries.filter((entry) => entry.unread !== true)) {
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
    const { entry, name, pinned, raw } = await found(sources, context, written);
    const from = { name: name.listed(), tree: sources.shipped };
    const card = await job(context, from, entry.kind, entry.base);
    return {
        name: name.toString(),
        source: name.listed(),
        kind: entry.kind.word,
        path: pinned.place?.where(fileOf(entry)) ?? `@${name.source}/${fileOf(entry)}`,
        summary: summary(raw),
        names: references(raw),
        ...(await usedBy(sources, context, name)),
        text: decoder.decode(raw),
        ...(card === undefined ? {} : { start: card.start }),
        ...(await shownSkills(sources, context, raw, card?.skills ?? [])),
    };
}

// value: the names of every file of one kind, of every source, but for a file that cannot be read.
export async function namesOf(
    sources: Sources,
    context: Context,
    kind: Of,
    unread: Unread,
): Promise<readonly string[]> {
    const names: string[] = [];
    for (const one of await all(sources, context, unread)) {
        const held = await apart(one, unread, async () => {
            const [entries] = await entriesOf(context, one.tree, sources);
            return entries.filter((entry) => entry.kind === kind && entry.unread !== true);
        });
        names.push(
            ...(held ?? []).map((entry) => new Name(sourced(one.name), entry.base).toString()),
        );
    }
    return names;
}
