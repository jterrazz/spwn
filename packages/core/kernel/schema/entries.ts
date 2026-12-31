import type { Put } from './change.ts';
import { mapping, nothing, sequence } from './node.ts';
import type { Node } from './node.ts';
import { appended, colonOf, oneLine } from './outline.ts';
import type { Held } from './outline.ts';
import {
    beginning,
    between,
    ByHandError,
    lastOf,
    lineAfter,
    lineEnd,
    lineStart,
    ownEnd,
    scalarAt,
    tokenAt,
} from './places.ts';
import type { Edit, Places } from './places.ts';
import { pairs, sayable } from './written.ts';

// value: a key the map does not write yet, after its last one.
function entered(places: Places, map: Node, change: Put): Edit[] {
    const opened = beginning(places, map);
    const pair = pairs({ [change.key]: change.value }, 'plain', map.line);
    const last = tokenAt(places, lastOf(places, opened), map.line);
    if (places.tokens[opened]?.kind === 'block-mapping-start') {
        const first = tokenAt(places, opened, map.line);
        const lead = between(places, lineStart(places, first), first.start.index);
        const own = ownEnd(places, lineEnd(places, last.end), lead.length, map.line);
        return [lineAfter(places, own, lead + pair)];
    }
    const closed = oneLine(places, opened, map.line);
    const held = map.items.at(-1);
    if (held === undefined) {
        const from = tokenAt(places, opened, map.line).end.index;
        return [{ from, put: ` ${pair} `, to: last.start.index }];
    }
    const { end } = tokenAt(places, lastOf(places, beginning(places, held)), map.line);
    if (end.index > tokenAt(places, closed, map.line).start.index) {
        throw new ByHandError(map.line, 'its last key is written in a shape Spwn does not change');
    }
    return [{ from: end.index, put: `, ${pair}`, to: end.index }];
}

function filled(places: Places, key: Node, value: string): Edit[] {
    const { index } = tokenAt(places, colonOf(places, key), key.line).end;
    return [{ from: index, put: ` ${value}`, to: index }];
}

function valued(places: Places, key: Node, old: Node, change: Put): Edit[] {
    if (old.form === sequence || old.form === mapping) {
        throw new ByHandError(old.line, `it holds ${old.is()}, not one value`);
    }
    const at = scalarAt(places, old);
    if (at === undefined && old.form === nothing) {
        return filled(places, key, sayable(change.value, 'plain', key.line));
    }
    const token = tokenAt(places, at ?? -1, old.line);
    if (token.style === 'folded' || token.style === 'literal') {
        throw new ByHandError(old.line, 'its value is a text of several lines');
    }
    const put = sayable(change.value, token.style, old.line);
    return [{ from: token.start.index, put, to: token.end.index }];
}

export function given(held: Held, change: Put): Edit[] {
    const { places, root } = held;
    const pair = pairs({ [change.key]: change.value }, 'plain', root.line);
    const [outer, inner] = change.within === undefined ? [null, root] : root.key(change.within);
    if (inner === null) {
        const name = sayable(change.within ?? '', 'plain', root.line);
        return appended(held, [`${name}: { ${pair} }`]);
    }
    const [key, old] = inner.key(change.key);
    if (key !== null && old !== null) {
        return valued(places, key, old, change);
    }
    if (inner === root) {
        return appended(held, [pair]);
    }
    if (outer !== null && inner.form === nothing && scalarAt(places, inner) === undefined) {
        return filled(places, outer, `{ ${pair} }`);
    }
    if (inner.form !== mapping) {
        throw new ByHandError(inner.line, `it holds ${inner.is()}, not a map of keys`);
    }
    return entered(places, inner, change);
}
