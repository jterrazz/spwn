import type { Context } from '@spwn/core/kernel/confirmation/context';
import { createHash } from 'node:crypto';

import type { Shown } from '../../contract/documents.ts';
import { unreadable } from '../../contract/modes.ts';
import { documentOf, fileOf, references } from '../domain/layout.ts';
import { Name, named, resolved, yours } from '../domain/name.ts';
import type { Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { all, apart, sourced, textOf } from './reading.ts';
import type { Read, Unread } from './reading.ts';

// value: the sum of the text of a file, which says one text from another.
export function sumOf(raw: Uint8Array): string {
    return createHash('sha256').update(raw).digest('hex');
}

// value: one file of the Library: what it is, the files it names, none when nobody can read it, and the paths a machine
// may follow it by.
type Node = {
    readonly kind: string;
    readonly name: string;
    readonly names: readonly string[];
    readonly paths: readonly string[];
    readonly unread: boolean;
};

function namesIn(text: Uint8Array, from: string): readonly string[] {
    return references(text).flatMap((reference) => {
        try {
            return [resolved(named(reference), from).toString()];
        } catch {
            return [];
        }
    });
}

function reads(text: Uint8Array): boolean {
    try {
        documentOf(text);
        return true;
    } catch {
        return false;
    }
}

// value: the files of one source, and the folders of it nobody could list, which may hold more.
async function nodesOf(context: Context, one: Read): Promise<Omit<Graph, 'unread'>> {
    const nodes: Node[] = [];
    const from = sourced(one.name);
    const [entries, faults] = await read(context, one.tree);
    for (const entry of entries) {
        const file = fileOf(entry);
        const text =
            entry.unread === true ? undefined : await textOf(context, one.tree, entry, one.name);
        nodes.push({
            kind: entry.kind.word,
            name: new Name(from, entry.base).toString(),
            names: text === undefined ? [] : namesIn(text, from),
            paths: [
                ...(one.place === undefined ? [] : [one.place.where(file)]),
                ...(one.name === yours ? [file, `./${file}`] : []),
            ],
            unread: text === undefined || !reads(text),
        });
    }
    const closed = faults.filter((fault) => fault.refused !== undefined || fault.file === '.');
    return { closed: closed.map(({ file }) => `${one.name}/${file}`), nodes };
}

// value: every file that reaches one of those named, themselves left out, in the order of the Library: the first step is
// the files that name one, and each next one those that name a file already reached.
function above(nodes: readonly Node[], from: readonly string[]): readonly Node[] {
    const reached = new Set(from);
    for (let size = 0; size !== reached.size;) {
        ({ size } = reached);
        for (const node of nodes) {
            if (node.names.some((one) => reached.has(one))) {
                reached.add(node.name);
            }
        }
    }
    return nodes.filter((node) => !from.includes(node.name) && reached.has(node.name));
}

type Graph = {
    readonly closed: readonly string[];
    readonly nodes: readonly Node[];
    readonly unread: readonly string[];
};

async function graphOf(sources: Sources, context: Context): Promise<Graph> {
    const nodes: Node[] = [];
    const [closed, unread]: [string[], string[]] = [[], []];
    const telling: Unread = (source) => {
        unread.push(source);
    };
    for (const one of await all(sources, context, telling)) {
        const held = await apart(one, telling, async () => await nodesOf(context, one));
        nodes.push(...(held?.nodes ?? []));
        closed.push(...(held?.closed ?? []));
    }
    return { closed, nodes, unread };
}

const machinefile = 'machinefile';

function nameOf({ name }: Node): string {
    return name;
}

type Unsure = { readonly above: readonly string[]; readonly files: readonly string[] };

// value: what may name a file of which nobody can say it: the files and the folders nobody could read, and every
// Machinefile that builds on one of those and is not known to reach it.
function unsureOf({ closed, nodes }: Graph, asked: string, sure: readonly string[]): Unsure {
    const lost = nodes.filter((node) => node.unread && node.name !== asked).map(nameOf);
    const over = above(nodes, lost).filter((node) => node.kind === machinefile);
    return {
        above: over.map(nameOf).filter((one) => one !== asked && !sure.includes(one)),
        files: [...lost, ...closed],
    };
}

// value: the files of the Library that name a file, every Machinefile that reaches it, those that may, and the shared
// sources that could not be read for one.
export async function reaching(
    sources: Sources,
    context: Context,
    name: Name,
): Promise<Pick<Shown, 'touches' | 'unread' | 'unsure' | 'usedBy'>> {
    const graph = await graphOf(sources, context);
    const { nodes, unread } = graph;
    const asked = name.toString();
    const touches = above(nodes, [asked])
        .filter((node) => node.kind === machinefile)
        .map(nameOf);
    const { above: over, files } = unsureOf(graph, asked, touches);
    const unsure = [...files, ...over];
    return {
        touches,
        usedBy: nodes.filter((node) => node.names.includes(asked)).map(nameOf),
        ...(unread.length === 0 ? {} : { unread }),
        ...(unsure.length === 0 ? {} : { unsure }),
    };
}

// invariant: machines nobody could read are never said to be none.
async function followingOf(sources: Sources, context: Context): Promise<readonly Follower[]> {
    try {
        return (await sources.following?.(context)) ?? [];
    } catch (error) {
        throw unreadable.because('the machines of this Mac', error);
    }
}

// value: what a change of one file touches: every Machinefile that holds it, itself first when it is one; the machines
// that follow one of those, by its name, by its path, or through a file of theirs; the shared sources nobody could
// read; and the files, and the machines, of which nobody can say whether it touches them.
export type Touched = {
    readonly files: readonly string[];
    readonly machines: readonly string[];
    readonly unread: readonly string[];
    readonly unsure: Unsure & { readonly machines: readonly string[] };
};

type Follower = Awaited<ReturnType<NonNullable<Sources['following']>>>[number];

// value: the words that name a file the change touches, one that holds a file nobody could read, and any file of the
// Library; and the sources that were not read whole.
type Words = {
    readonly doubted: ReadonlySet<string>;
    readonly known: ReadonlySet<string>;
    readonly partial: ReadonlySet<string>;
    readonly touched: ReadonlySet<string>;
};

function wordsOf(nodes: readonly Node[]): ReadonlySet<string> {
    return new Set(nodes.flatMap((node) => [node.name, ...node.paths]));
}

// value: whether a file is his own of no source: a path, which only the brick that plans it can read.
function isPath(file: string): boolean {
    return !file.startsWith('@') && (file.includes('/') || file.endsWith('.yaml'));
}

// value: whether a name nobody knows is one of a source that was not read whole.
function ofPartial(file: string, { partial }: Words): boolean {
    return partial.has(file.startsWith('@') ? (file.split('/')[0] ?? '') : `@${yours}`);
}

// value: whether a file of no source reaches one the change touches, through its parents and the pieces it asks.
async function reaches(
    sources: Sources,
    context: Context,
    file: string,
    { touched }: Words,
): Promise<'no' | 'unsure' | 'yes'> {
    const verdict = await sources.judge?.(context, file);
    if (verdict?.reached.some((one) => touched.has(one)) === true) {
        return 'yes';
    }
    return verdict === undefined || verdict.unread !== undefined ? 'unsure' : 'no';
}

// value: whether a machine follows a file the change touches, `unsure` when nobody can say.
async function follows(
    sources: Sources,
    context: Context,
    { file, unread }: Follower,
    words: Words,
): Promise<'no' | 'unsure' | 'yes'> {
    if (words.touched.has(file)) {
        return 'yes';
    }
    if (unread === true || words.doubted.has(file)) {
        return 'unsure';
    }
    if (words.known.has(file)) {
        return 'no';
    }
    if (isPath(file)) {
        return await reaches(sources, context, file, words);
    }
    return ofPartial(file, words) ? 'unsure' : 'no';
}

export async function touchedBy(sources: Sources, context: Context, name: Name): Promise<Touched> {
    const graph = await graphOf(sources, context);
    const { closed, nodes, unread } = graph;
    const asked = name.toString();
    const holding = [...nodes.filter((node) => node.name === asked), ...above(nodes, [asked])];
    const lost = nodes.filter((node) => node.unread);
    const partial = [...unread, ...closed.map((folder) => folder.split('/')[0] ?? '')];
    const files = holding.filter((node) => node.kind === machinefile).map(nameOf);
    const words: Words = {
        doubted: wordsOf([...lost, ...above(nodes, lost.map(nameOf))]),
        known: wordsOf(nodes),
        partial: new Set(partial.map((source) => `@${source}`)),
        touched: wordsOf(holding),
    };
    const machines = { no: new Set<string>(), unsure: new Set<string>(), yes: new Set<string>() };
    for (const one of await followingOf(sources, context)) {
        machines[await follows(sources, context, one, words)].add(one.machine);
    }
    return {
        files,
        machines: [...machines.yes],
        unread,
        unsure: {
            ...unsureOf(graph, asked, files),
            machines: [...machines.unsure.difference(machines.yes)],
        },
    };
}
