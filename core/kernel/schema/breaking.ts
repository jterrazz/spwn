import { generator } from './generate.ts';
import { mapping, Node, sequence, text } from './node.ts';
import type { Shape } from './shape.ts';

function taken(n: Node | null, key: string): boolean {
    if (n?.form !== mapping) {
        return false;
    }
    const at = n.keys.findIndex((one) => one.text === key);
    if (at === -1) {
        return false;
    }
    n.keys.splice(at, 1);
    n.items.splice(at, 1);
    return true;
}

function set(n: Node | null, to: Node): boolean {
    if (n === null) {
        return false;
    }
    Object.assign(n, {
        column: to.column,
        form: to.form,
        items: to.items,
        keys: to.keys,
        line: to.line,
        text: to.text,
    });
    return true;
}

function armsOf(shape: Shape, id: string): readonly string[] {
    return shape.groups.find((one) => one.id === id)?.arms ?? [];
}

type Target = {
    readonly at: Shape;
    readonly inner: Node | null;
    readonly object: Node | null;
    readonly target: Node;
};

function located(root: Node, at: Shape, path: string): null | Target {
    const [target] = root.at(path);
    if (target === undefined) {
        return null;
    }
    const inner =
        target.form === sequence && at.form === 'list' ? (target.items[0] ?? null) : target;
    const listed = at.form === 'list' && at.of?.form === 'object';
    return {
        at: listed && at.of !== null ? at.of : at,
        inner,
        object: listed ? inner : target,
        target,
    };
}

function missingKey(root: Node, path: string): boolean {
    const cut = path.lastIndexOf('.');
    const parent = path.slice(0, Math.max(cut, 0));
    const key = path.slice(cut + 1);
    return root.at(parent).some((holder) => holder.opened().some((opened) => taken(opened, key)));
}

const odd = ['!', 'A B', '0', '-', 'a b c', 'é'];

function unfit(at: Shape, inner: Node | null): boolean {
    if (at.form === 'map' && inner?.form === mapping) {
        return unfitEntry(at, inner);
    }
    for (const limit of [...at.limits, ...(at.of?.limits ?? [])]) {
        if (limit.pattern !== '') {
            const misfit = odd.find((one) => !new RegExp(limit.pattern, 'u').test(one));
            if (misfit !== undefined) {
                return set(inner, new Node(text, 0, 0, misfit));
            }
        }
    }
    return false;
}

// value: a map given one entry that does not fit: its first key renamed to a text its key limit refuses, or, with no
// such limit, its first value made one its value limit refuses.
function unfitEntry(at: Shape, target: Node): boolean {
    const [key] = target.keys;
    const [value] = target.items;
    if (key === undefined || value === undefined) {
        return false;
    }
    for (const limit of at.limits) {
        const misfit = odd.find((one) => !new RegExp(limit.pattern, 'u').test(one));
        if (limit.pattern !== '' && misfit !== undefined) {
            return set(key, new Node(text, 0, 0, misfit));
        }
    }
    return at.of === null ? false : unfit(at.of, value);
}

function paired(at: Shape, object: Node | null, id: string): boolean {
    if (object?.form !== mapping) {
        return false;
    }
    for (const arm of armsOf(at, id)) {
        const [key] = object.key(arm);
        if (key === null) {
            const field = at.fields.find((one) => one.key === arm);
            object.keys.push(new Node(text, 0, 0, arm));
            object.items.push(
                field === undefined ? new Node(text, 0, 0, 'x') : generator(2).node(field.shape, 0),
            );
            return true;
        }
    }
    return false;
}

function grouped(at: Shape, object: Node | null, id: string): boolean {
    if (object?.form !== mapping) {
        return false;
    }
    for (const arm of armsOf(at, id)) {
        taken(object, arm);
    }
    return true;
}

function brokenAt(found: Target, obligation: string): boolean {
    const { at, inner, object, target } = found;
    switch (obligation) {
        case 'wrong-type': {
            if (at.limits.some((limit) => limit.rule === 'one-as-text')) {
                return set(target, new Node(mapping, 0, 0));
            }
            return target.form === sequence || target.form === mapping
                ? set(target, new Node(text, 0, 0, 'x'))
                : set(target, new Node(sequence, 0, 0));
        }
        case 'unknown-key': {
            if (object?.form !== mapping) {
                return false;
            }
            object.keys.push(new Node(text, 0, 0, 'unknowable'));
            object.items.push(new Node(text, 0, 0, 'x'));
            return true;
        }
        case 'no-word': {
            return set(inner, new Node(text, 0, 0, 'zz-no-word'));
        }
        case 'empty-text': {
            return set(inner, new Node(text, 0, 0, ''));
        }
        case 'does-not-fit': {
            return unfit(at, inner);
        }
        case 'too-few': {
            if (target.form !== sequence) {
                return false;
            }
            target.items = [];
            return true;
        }
        case 'twice': {
            if (inner?.form !== text) {
                return false;
            }
            target.items.push(new Node(text, 0, 0, inner.text));
            return true;
        }
        default: {
            if (obligation.startsWith('none.')) {
                return grouped(at, object, obligation.slice('none.'.length));
            }
            return (
                obligation.startsWith('two.') && paired(at, object, obligation.slice('two.'.length))
            );
        }
    }
}

export function broken(root: Node, shape: null | Shape, path: string, obligation: string): boolean {
    const found = shape === null ? null : located(root, shape, path);
    if (found === null || shape === null) {
        return false;
    }
    if (obligation === 'no-kind') {
        return taken(root, 'kind');
    }
    if (obligation === 'other-kind') {
        return set(root.key('kind')[1], new Node(text, 0, 0, 'other'));
    }
    return obligation === 'missing' ? missingKey(root, path) : brokenAt(found, obligation);
}
