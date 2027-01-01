import type { Context } from '@spwn/core/kernel/confirmation/context';
import { createHash } from 'node:crypto';

import type { Shown } from '../../contract/documents.ts';
import { unreadable } from '../../contract/modes.ts';
import { fileOf, references } from '../domain/layout.ts';
import { Name, named, resolved, yours } from '../domain/name.ts';
import type { Following, Sources } from './gateway/gateways.ts';
import { read } from './layout.ts';
import { all, apart, sourced, textOf } from './reading.ts';
import type { Read, Unread } from './reading.ts';

// value: the sum of the text of a file, which says one text from another.
export function sumOf(raw: Uint8Array): string {
    return createHash('sha256').update(raw).digest('hex');
}

// value: one file of the Library: what it is, the files it names, and the paths a machine may follow it by.
type Node = {
    readonly kind: string;
    readonly name: string;
    readonly names: readonly string[];
    readonly paths: readonly string[];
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

async function nodesOf(context: Context, one: Read): Promise<readonly Node[]> {
    const nodes: Node[] = [];
    const from = sourced(one.name);
    const [entries] = await read(context, one.tree);
    for (const entry of entries.filter((held) => held.unread !== true)) {
        const file = fileOf(entry);
        nodes.push({
            kind: entry.kind.word,
            name: new Name(from, entry.base).toString(),
            names: namesIn(await textOf(context, one.tree, entry, one.name), from),
            paths: [
                ...(one.place === undefined ? [] : [one.place.where(file)]),
                ...(one.name === yours ? [file, `./${file}`] : []),
            ],
        });
    }
    return nodes;
}

// value: every file that reaches one, itself left out, in the order of the Library: the first step is the files that
// name it, and each next one those that name a file already reached.
function above(nodes: readonly Node[], name: string): readonly Node[] {
    const reached = new Set([name]);
    for (let size = 0; size !== reached.size;) {
        ({ size } = reached);
        for (const node of nodes) {
            if (node.names.some((one) => reached.has(one))) {
                reached.add(node.name);
            }
        }
    }
    return nodes.filter((node) => node.name !== name && reached.has(node.name));
}

type Graph = { readonly nodes: readonly Node[]; readonly unread: readonly string[] };

async function graphOf(sources: Sources, context: Context): Promise<Graph> {
    const nodes: Node[] = [];
    const unread: string[] = [];
    const telling: Unread = (source) => {
        unread.push(source);
    };
    for (const one of await all(sources, context, telling)) {
        nodes.push(...((await apart(one, telling, async () => await nodesOf(context, one))) ?? []));
    }
    return { nodes, unread };
}

const machinefile = 'machinefile';

// value: the files of the Library that name a file, every Machinefile that reaches it, and the shared sources that
// could not be read for one.
export async function reaching(
    sources: Sources,
    context: Context,
    name: Name,
): Promise<Pick<Shown, 'touches' | 'unread' | 'usedBy'>> {
    const { nodes, unread } = await graphOf(sources, context);
    const asked = name.toString();
    return {
        touches: above(nodes, asked)
            .filter((node) => node.kind === machinefile)
            .map((node) => node.name),
        usedBy: nodes.filter((node) => node.names.includes(asked)).map((node) => node.name),
        ...(unread.length === 0 ? {} : { unread }),
    };
}

// invariant: machines nobody could read are never said to be none.
async function followingOf(sources: Sources, context: Context): ReturnType<Following> {
    try {
        return (await sources.following?.(context)) ?? [];
    } catch (error) {
        throw unreadable.because('the machines of this Mac', error);
    }
}

// value: what a change of one file touches: every Machinefile that holds it, itself first when it is one; the machines
// that follow one of those, by its name or by its path; and the shared sources nobody could read for more.
export type Touched = {
    readonly files: readonly string[];
    readonly machines: readonly string[];
    readonly unread: readonly string[];
};

export async function touchedBy(sources: Sources, context: Context, name: Name): Promise<Touched> {
    const { nodes, unread } = await graphOf(sources, context);
    const asked = name.toString();
    const touched = [...nodes.filter((node) => node.name === asked), ...above(nodes, asked)].filter(
        (node) => node.kind === machinefile,
    );
    const words = new Set(touched.flatMap((node) => [node.name, ...node.paths]));
    const follow = await followingOf(sources, context);
    const machines = follow.filter((one) => words.has(one.file)).map((one) => one.machine);
    return {
        files: touched.map((node) => node.name),
        machines: [...new Set(machines)],
        unread,
    };
}
