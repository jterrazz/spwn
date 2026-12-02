import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { isRecord } from './store.ts';
import type { Input, Tree } from './tree.ts';

// value: what a suite is keyed on: one brick with the bricks in its transitive needs, or the whole tracked tree minus
// `docs/`, for a suite that belongs to no brick.
export type Scope = { readonly kind: 'brick'; readonly path: string } | { readonly kind: 'tree' };

// value: the bricks of a tree and what each declares it needs, read from the `brick.yaml` of each.
export interface Graph {
    readonly needs: ReadonlyMap<string, readonly string[]>;
}

const declaration = '/brick.yaml';

function needsOf(text: string): string[] {
    const fields: unknown = Bun.YAML.parse(text);
    if (!isRecord(fields) || !Array.isArray(fields.needs)) {
        return [];
    }
    return fields.needs.filter((one): one is string => typeof one === 'string');
}

// invariant: the graph is read from the `brick.yaml` files git holds at the commit, in a clone equal to it.
export function graphOf(root: string, tree: Tree): Graph {
    const needs = new Map<string, readonly string[]>();
    for (const [path, entry] of tree.entries) {
        if (entry.type === 'blob' && path.endsWith(declaration)) {
            const text = readFileSync(join(root, path), 'utf8');
            needs.set(path.slice(0, -declaration.length), needsOf(text));
        }
    }
    return { needs };
}

// value: a brick and every brick it needs, directly or through another, as the paths of their folders.
export function closureOf(graph: Graph, brick: string): string[] {
    const reached = new Set<string>();
    const pending = [brick];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
        if (!reached.has(next)) {
            reached.add(next);
            pending.push(...(graph.needs.get(next) ?? []));
        }
    }
    return [...reached].toSorted();
}

// invariant: a suite's inputs are DECLARED: a brick's suite reads the folders of its brick and of every brick in its
// transitive needs, tests included, which sit in them; a suite with no brick reads every path of the root but `docs`.
// The toolchain's part of the key (lockfile, pinned Bun, packages, the runner's own tree) is the fixed key's.
export function inputsFor(scope: Scope, graph: Graph, tree: Tree): Input[] {
    if (scope.kind === 'brick') {
        return closureOf(graph, scope.path).map((path) => ({ kind: 'tree', path }));
    }
    return (tree.children.get('') ?? [])
        .map((name) => name.slice(name.indexOf(' ') + 1))
        .filter((name) => name !== 'docs')
        .toSorted()
        .map((path) => ({ kind: 'tree', path }));
}
