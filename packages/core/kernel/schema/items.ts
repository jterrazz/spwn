import { matches } from './change.ts';
import type { Add, Drop } from './change.ts';
import { nothing } from './node.ts';
import type { Node } from './node.ts';
import { appended, colonOf, oneLine } from './outline.ts';
import type { Held } from './outline.ts';
import {
    beginning,
    between,
    ByHandError,
    commentedBetween,
    lastOf,
    lineAfter,
    lineEnd,
    lineStart,
    ownEnd,
    scalarAt,
    styleOf,
    tokenAt,
    withoutBlanks,
} from './places.ts';
import type { Edit, LineEnd, Places } from './places.ts';
import type { Style } from './scan.ts';
import { pairs, sayable } from './written.ts';

// value: an item written on the line after one that ends, where no comment below would read as its own.
function firstItem({ indent, places }: Held, end: LineEnd, item: string, line: number): Edit {
    if (ownEnd(places, end, indent.length, line) !== end) {
        throw new ByHandError(line, 'a comment below it would read as the comment of the item');
    }
    return lineAfter(places, end, `${indent}- ${item}`);
}

function itemOf(change: Add, style: Style, line: number): string {
    return change.beside === undefined
        ? sayable(change.item, style, line)
        : `{ ${pairs({ [change.by]: change.item, ...change.beside }, style, line)} }`;
}

// value: an empty list becomes a list of one item a line, its brackets taken away.
function begun(held: Held, key: Node, list: Node, change: Add): Edit[] {
    const { places } = held;
    const colon = tokenAt(places, colonOf(places, key), key.line);
    const item = itemOf(change, 'plain', key.line);
    if (list.form === nothing) {
        if (scalarAt(places, list) !== undefined) {
            throw new ByHandError(
                list.line,
                'a word that means nothing stands where the list goes',
            );
        }
        return [firstItem(held, lineEnd(places, colon.end), item, key.line)];
    }
    const closed = tokenAt(places, oneLine(places, beginning(places, list), list.line), list.line);
    if (closed.end.line !== colon.end.line) {
        throw new ByHandError(list.line, 'its brackets are not on the line of its key');
    }
    return [
        { from: colon.end.index, put: '', to: closed.end.index },
        firstItem(held, lineEnd(places, closed.end), item, key.line),
    ];
}

export function added(held: Held, change: Add): Edit[] {
    const { indent, places, root } = held;
    const [key, list] = root.key(change.key);
    if (key === null || list === null) {
        const item = itemOf(change, 'plain', root.line);
        return appended(held, [
            `${sayable(change.key, 'plain', root.line)}:`,
            `${indent}- ${item}`,
        ]);
    }
    const last = list.items.at(-1);
    if (last === undefined) {
        return begun(held, key, list, change);
    }
    const at = beginning(places, last);
    const [, named] = last.key(change.by);
    const item = itemOf(change, styleOf(places, named ?? last), last.line);
    const { end } = tokenAt(places, lastOf(places, at), last.line);
    const opened = beginning(places, list);
    if (places.tokens[opened]?.kind === 'flow-sequence-start') {
        oneLine(places, opened, list.line);
        return [{ from: end.index, put: `, ${item}`, to: end.index }];
    }
    const [dash, first] = [tokenAt(places, at - 1, last.line), tokenAt(places, at, last.line)];
    const from = lineStart(places, dash);
    const beside = dash.end.line === first.start.line;
    const lead = beside
        ? between(places, from, first.start.index)
        : `${between(places, from, dash.end.index)} `;
    const own = ownEnd(places, lineEnd(places, end), dash.start.column, last.line);
    return [lineAfter(places, own, lead + item)];
}

function droppedInline(places: Places, list: Node, at: number): Edit[] {
    const opened = beginning(places, list);
    const closed = oneLine(places, opened, list.line);
    const startOf = (node: Node): number =>
        tokenAt(places, beginning(places, node), node.line).start.index;
    const endOf = (node: Node): number =>
        tokenAt(places, lastOf(places, beginning(places, node)), node.line).end.index;
    const [before, item, after] = [list.items[at - 1], list.items[at], list.items[at + 1]];
    if (item !== undefined && before !== undefined) {
        return [{ from: endOf(before), put: '', to: endOf(item) }];
    }
    if (item !== undefined && after !== undefined) {
        return [{ from: startOf(item), put: '', to: startOf(after) }];
    }
    const from = tokenAt(places, opened, list.line).end.index;
    return [{ from, put: '', to: tokenAt(places, closed, list.line).start.index }];
}

// value: the lines of an item, its own comment with them.
function linesOf(places: Places, item: Node): Edit {
    const first = beginning(places, item);
    const last = lastOf(places, first);
    if (commentedBetween(places, first - 1, last)) {
        throw new ByHandError(item.line, 'a comment stands inside it');
    }
    const dash = tokenAt(places, first - 1, item.line);
    const end = lineEnd(places, tokenAt(places, last, item.line).end);
    if (ownEnd(places, end, dash.start.column, item.line) !== end) {
        throw new ByHandError(item.line, 'a comment stands under it');
    }
    return { from: lineStart(places, dash), put: '', to: withoutBlanks(places, end.next) };
}

export function removed({ places, root }: Held, change: Drop): Edit[] {
    const [key, list] = root.key(change.key);
    if (key === null || list === null) {
        return [];
    }
    const [at = 0, twice] = matches(list, change);
    if (twice !== undefined) {
        const { line } = list.items[twice] ?? list;
        throw new ByHandError(line, 'the list holds it more than once');
    }
    if (places.tokens[beginning(places, list)]?.kind === 'flow-sequence-start') {
        return droppedInline(places, list, at);
    }
    const gone = linesOf(places, list.items[at] ?? list);
    if (list.items.length > 1) {
        return [gone];
    }
    const colon = tokenAt(places, colonOf(places, key), key.line).end.index;
    return [{ from: colon, put: ' []', to: colon }, gone];
}
