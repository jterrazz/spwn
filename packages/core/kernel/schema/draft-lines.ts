import type { Node } from './node.ts';
import { mapping, sequence } from './node.ts';
import { appended, colonOf, habit } from './outline.ts';
import {
    beginning,
    between,
    ByHandError,
    edited,
    lastOf,
    lineEnd,
    lineStart,
    placesOf,
    styleOf,
    tokenAt,
} from './places.ts';
import type { Edit, Places } from './places.ts';
import { Reading } from './reading.ts';
import { tree } from './tree.ts';
import { sayable } from './written.ts';

export type Fields = Readonly<Record<string, unknown>>;

export function fields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: the spelling of a new value. The caller reads the resulting document again before returning any text.
function inline(value: unknown): string {
    if (typeof value === 'string' || typeof value === 'number') {
        return sayable(value, 'plain', 1);
    }
    if (value === null || typeof value === 'boolean') {
        return String(value);
    }
    if (Array.isArray(value)) {
        return `[${value.map(inline).join(', ')}]`;
    }
    if (fields(value)) {
        const words = Object.entries(value).map(
            ([k, v]) => `${sayable(k, 'plain', 1)}: ${inline(v)}`,
        );
        return words.length > 0 ? `{ ${words.join(', ')} }` : '{}';
    }
    throw new TypeError('This value has no document spelling.');
}

function lines(key: string, value: unknown): string[] {
    const name = sayable(key, 'plain', 1);
    return Array.isArray(value) && value.length > 0
        ? [`${name}:`, ...value.map((item: unknown) => `    - ${inline(item)}`)]
        : [`${name}: ${inline(value)}`];
}

export function firstText(after: Fields): string {
    return `${Object.entries(after)
        .flatMap(([key, value]) => lines(key, value))
        .join('\n')}\n`;
}

function guarded(places: Places, node: Node) {
    const start = beginning(places, node);
    const stop = lastOf(places, start);
    const first = tokenAt(places, start, node.line);
    const { end } = tokenAt(places, stop, node.line);
    if (first.style === 'literal' || first.style === 'folded') {
        throw new ByHandError(node.line, 'edit a block scalar in YAML');
    }
    for (let i = start; i < stop; i++) {
        const left = tokenAt(places, i, node.line).end.index;
        const right = tokenAt(places, i + 1, node.line).start.index;
        if (between(places, left, right).includes('#')) {
            throw new ByHandError(node.line, 'a comment belongs to the part being replaced');
        }
    }
    return { start, stop, first, end };
}

function remove(places: Places, parent: Node, key: Node, value: Node): Edit {
    const { stop, end, first: content } = guarded(places, value);
    const start = beginning(places, key);
    const first = tokenAt(places, start, key.line);
    const annotated = between(places, first.end.index, content.start.index).includes('#');
    const form = tokenAt(places, beginning(places, parent), parent.line);
    if (form.kind === 'flow-mapping-start') {
        if (annotated) {
            throw new ByHandError(key.line, 'a comment precedes the value being removed');
        }
        const comma = places.tokens[stop + 1];
        const before = places.tokens[start - 2];
        if (comma?.kind === 'flow-entry') {
            return { from: first.start.index, to: comma.end.index, put: '' };
        }
        if (before?.kind === 'flow-entry') {
            return { from: before.start.index, to: end.index, put: '' };
        }
        return { from: first.start.index, to: end.index, put: '' };
    }
    const from = lineStart(places, first);
    const to = lineEnd(places, end).next;
    if (!annotated) {
        return { from, to, put: '' };
    }
    const colon = tokenAt(places, colonOf(places, key), key.line);
    const put = between(places, lineEnd(places, colon.end).next, lineStart(places, content));
    return { from, to, put };
}

function substitute(places: Places, item: Node, next: unknown): Edit {
    const { first, end } = guarded(places, item);
    const put =
        typeof next === 'string' ? sayable(next, styleOf(places, item), item.line) : inline(next);
    return { from: first.start.index, to: end.index, put };
}

type Change = {
    readonly key: string;
    readonly within?: string;
    readonly member?: string;
    readonly value?: unknown;
    readonly field?: string;
};

function memberOf(list: Node, name: string): Node {
    const matches = list.items.filter((item) => {
        const id = item.form === mapping ? item.key('name')[1] : item;
        return id?.text === name;
    });
    if (list.form !== sequence || matches.length !== 1 || !matches[0]) {
        throw new ByHandError(list.line, 'select one unique item by name');
    }
    return matches[0];
}

function listEdit(places: Places, list: Node, name: string, change: Change): Edit {
    const item = memberOf(list, name);
    if (change.field === undefined) {
        return substitute(places, item, change.value);
    }
    const [, held] = item.key(change.field);
    if (!held) {
        throw new ByHandError(item.line, 'the selected field was not found');
    }
    return substitute(places, held, change.value);
}

function changes(places: Places, root: Node, change: Change): readonly Edit[] {
    const parent = change.within === undefined ? root : root.key(change.within)[1];
    if (!parent) {
        throw new ByHandError(root.line, 'the selected map was not found');
    }
    const [key, value] = parent.key(change.key);
    if (!key || !value) {
        if (parent !== root || change.value === undefined) {
            throw new ByHandError(parent.line, 'edit this map in YAML');
        }
        return appended(
            { places, root, indent: habit(places, root) },
            lines(change.key, change.value),
        );
    }
    if (change.member !== undefined) {
        return [listEdit(places, value, change.member, change)];
    }
    if (change.value === undefined) {
        return [remove(places, parent, key, value)];
    }
    return [substitute(places, value, change.value)];
}

// invariant: the input was read by the caller. Return only edits on the source tokens, with its byte order mark intact.
export function changedText(source: string, change: Change): string {
    const reading = new Reading({ file: '', head: '', see: '' });
    const root = tree(source, reading);
    if (!root || reading.count > 0) {
        throw new Error(reading.sorted().sentences().join('\n'));
    }
    const lead = source.startsWith('\uFEFF') ? '\uFEFF' : '';
    const places = placesOf(source.slice(lead.length));
    return lead + edited(places, changes(places, root, change));
}
