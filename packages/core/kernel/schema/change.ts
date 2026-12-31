import { mapping, Node, nothing, number, sequence, text } from './node.ts';
import { ByHandError } from './places.ts';
import type { Worth } from './written.ts';

// value: an item of a list the document holds, added by its name or dropped by it. An item is a text, or a map whose key
// `by` holds the name; `beside` is what the added map says more.
export type Add = {
    readonly beside?: Readonly<Record<string, Worth>>;
    readonly by: string;
    readonly does: 'add';
    readonly item: string;
    readonly key: string;
};
export type Drop = {
    readonly by: string;
    readonly does: 'drop';
    readonly item: string;
    readonly key: string;
};

// value: one scalar the document holds, or a map it holds, given a value.
export type Put = {
    readonly does: 'set';
    readonly key: string;
    readonly value: Worth;
    readonly within?: string;
};

export type Change = Add | Drop | Put;

function nameOf(node: Node, by: string): Node | undefined {
    const [, named] = node.key(by);
    const said = node.form === mapping ? named : node;
    return said === null || said.form === sequence || said.form === mapping ? undefined : said;
}

export function matches(list: Node, change: Add | Drop): number[] {
    return list.items.flatMap((one, at) => {
        const said = nameOf(one, change.by);
        if (said?.text !== change.item) {
            return [];
        }
        if (said.form !== text) {
            throw new ByHandError(said.line, `it holds ${said.is()} where a name goes`);
        }
        return [at];
    });
}

function copied(node: Node): Node {
    const made = new Node(node.form, node.line, node.column, node.text);
    made.keys = [...node.keys];
    made.items = [...node.items];
    return made;
}

function scalarOf(value: Worth): Node {
    return new Node(typeof value === 'number' ? number : text, 1, 1, String(value));
}

function hold(map: Node, name: string, value: Node): void {
    const at = map.keys.findIndex((one) => one.text === name);
    if (at === -1) {
        map.keys.push(scalarOf(name));
        map.items.push(value);
    } else {
        map.items[at] = value;
    }
}

function mapOf(entries: Readonly<Record<string, Worth>>): Node {
    const made = new Node(mapping, 1, 1);
    for (const [key, value] of Object.entries(entries)) {
        hold(made, key, scalarOf(value));
    }
    return made;
}

// value: the document as it must read once changed, made from its values alone and never from the new text.
export function wanted(root: Node, change: Change): Node {
    const made = copied(root);
    if (change.does === 'set') {
        const [, inner] = change.within === undefined ? [null, null] : root.key(change.within);
        const holder = inner?.form === mapping ? copied(inner) : new Node(mapping, 1, 1);
        hold(change.within === undefined ? made : holder, change.key, scalarOf(change.value));
        if (change.within !== undefined) {
            hold(made, change.within, holder);
        }
        return made;
    }
    const [, old] = root.key(change.key);
    const list = new Node(sequence, 1, 1);
    list.items = [...(old?.items ?? [])];
    if (change.does === 'drop') {
        list.items = list.items.filter((one) => nameOf(one, change.by)?.text !== change.item);
    } else if (change.beside === undefined) {
        list.items.push(scalarOf(change.item));
    } else {
        list.items.push(mapOf({ [change.by]: change.item, ...change.beside }));
    }
    hold(made, change.key, list);
    return made;
}

export function alike(a: Node, b: Node): boolean {
    return (
        a.form === b.form &&
        a.text === b.text &&
        a.keys.length === b.keys.length &&
        a.items.length === b.items.length &&
        a.keys.every((one, at) => one.text === b.keys[at]?.text) &&
        a.items.every((one, at) => {
            const other = b.items[at];
            return other !== undefined && alike(one, other);
        })
    );
}

function saysAlready(root: Node, change: Put): boolean {
    const [, inner] = change.within === undefined ? [null, root] : root.key(change.within);
    const [, old] = inner?.key(change.key) ?? [null, null];
    return old !== null && alike(old, scalarOf(change.value));
}

// value: whether the document needs no change: it lists what is added, lacks what is dropped, or says the value.
export function holdsAlready(root: Node, change: Change): boolean {
    if (change.does === 'set') {
        return saysAlready(root, change);
    }
    const [, list] = root.key(change.key);
    if (list !== null && list.form !== sequence && list.form !== nothing) {
        throw new ByHandError(list.line, `it holds ${list.is()}, not a list`);
    }
    return (list !== null && matches(list, change).length > 0) === (change.does === 'add');
}
