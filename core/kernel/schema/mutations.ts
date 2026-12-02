import { generate, generator, print } from './generate.ts';
import { mapping, Node, Refusals, sequence, text } from './node.ts';
import type { Described } from './object.ts';
import { exercises, onASystem } from './properties.ts';
import type { Shape } from './shape.ts';

// value: one document refused under one obligation: the generated document with one thing wrong, and the property
// and the rule its refusal must name.
export type Mutation = {
    readonly document: Node;
    readonly obligation: string;
    readonly property: string;
};

function clone(n: Node): Node {
    const copy = new Node(n.form, n.line, n.column, n.text);
    copy.keys = n.keys.map(clone);
    copy.items = n.items.map(clone);
    return copy;
}

function shapeAt(root: Shape, path: string): null | Shape {
    let at: null | Shape = root;
    if (path === '') {
        return at;
    }
    for (const key of path.split('.')) {
        if (at?.form === 'list') {
            at = at.of;
        }
        at = at?.fields.find((one) => one.key === key)?.shape ?? null;
    }
    return at;
}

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
    for (const limit of [...at.limits, ...(at.of?.limits ?? [])]) {
        if (limit.pattern !== '') {
            const text_ = odd.find((one) => !new RegExp(limit.pattern, 'u').test(one));
            if (text_ !== undefined) {
                return set(inner, new Node(text, 0, 0, text_));
            }
        }
    }
    return false;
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

function broken(root: Node, shape: null | Shape, path: string, obligation: string): boolean {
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

// invariant: each refusal a property owes is reached from a document the description allows by one change, made at
// the property: a key taken out, a value of another form, a key no document has, a word of no list, a text the
// pattern refuses or that is empty, a list too short or holding one text twice, a group left with none of its keys
// or given two. A rule across keys and a retired key are written by a person, never mutated.
export function mutations(d: Described, valid: Node): Mutation[] {
    const made: Mutation[] = [];
    const root = d.describe();
    for (const property of d.properties()) {
        const at = shapeAt(root, property.path);
        for (const obligation of property.owes) {
            const changed = clone(valid);
            if (broken(changed, at, property.path, obligation)) {
                made.push({ document: changed, obligation, property: property.path });
            }
        }
    }
    return made;
}

function reached(d: Described, root: Node, into: Set<string>): void {
    for (const property of d.properties()) {
        for (const obligation of property.owes) {
            if (exercises(property, obligation, root, new Refusals([])) === '') {
                into.add(`${property.path} ${obligation}`);
            }
        }
    }
}

function mutated(d: Described, seed: number, root: Node, into: Set<string>): string[] {
    const faults: string[] = [];
    for (const m of mutations(d, root)) {
        const printed = print(m.document);
        const [, refused] = d.judge('mutated.yaml', printed);
        if (
            refused.list.some((one) => one.rule === m.obligation && one.property() === m.property)
        ) {
            into.add(`${m.property} ${m.obligation}`);
        } else {
            faults.push(
                `seed ${String(seed)}: \`${m.property}\` owes \`${m.obligation}\`, and its mutation is not refused so:\n${refused.error()}\n${printed}`,
            );
        }
    }
    return faults;
}

// invariant: what comes free from a description holds on every seed: each generated document is read whole, or is
// refused by a rule across keys alone; its print read back prints the same; each mutation of it is refused at its
// property under its obligation; and over the seeds every obligation a document can prove is reached, but a proof
// on a system, a rule across keys and a retired key, which a person writes. It answers what does not hold.
export function generated(d: Described, seeds: number): string[] {
    const faults: string[] = [];
    const into = new Set<string>();
    let accepted = 0;
    for (let seed = 0; seed < seeds; seed++) {
        const printed = print(generate(d, seed));
        const [root, refusals] = d.judge('generated.yaml', printed);
        if (refusals.list.some((one) => !one.rule.startsWith('rule.'))) {
            faults.push(
                `seed ${String(seed)}: a generated document is refused:\n${refusals.error()}\n${printed}`,
            );
        } else if (refusals.length === 0 && root !== null) {
            accepted++;
            const again = print(root);
            if (again !== printed) {
                faults.push(
                    `seed ${String(seed)}: the print read back prints otherwise:\n${printed}\n${again}`,
                );
            }
            reached(d, root, into);
            faults.push(...mutated(d, seed, root, into));
        }
    }
    if (accepted === 0) {
        return [...faults, `none of ${String(seeds)} generated documents is read whole`];
    }
    for (const property of d.properties()) {
        for (const obligation of property.owes) {
            const written =
                obligation === onASystem ||
                obligation.startsWith('rule.') ||
                obligation.startsWith('retired.');
            if (!written && !into.has(`${property.path} ${obligation}`)) {
                faults.push(
                    `\`${property.path}\` owes \`${obligation}\`, and no generated document reaches it in ${String(seeds)} seeds`,
                );
            }
        }
    }
    return faults;
}
