import { broken } from './breaking.ts';
import { generate, print } from './generate.ts';
import { Node } from './node.ts';
import type { Described } from './object.ts';
import { exercises, onASystem } from './properties.ts';
import { Refusals } from './refusals.ts';
import type { Shape } from './shape.ts';

// value: one document refused under one obligation: the generated document with one thing wrong, and the property
// and the rule its refusal must name.
type Mutation = {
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

// invariant: each refusal a property owes is reached from a document the description allows by one change, made at
// the property: a key taken out, a value of another form, a key no document has, a word of no list, a text the
// pattern refuses or that is empty, a list too short or holding one text twice, a group left with none of its keys
// or given two. A rule across keys and a retired key are written by a person, never mutated.
function mutations(d: Described, valid: Node): Mutation[] {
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

function unreached(d: Described, seeds: number, into: ReadonlySet<string>): string[] {
    const faults: string[] = [];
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
    return [...faults, ...unreached(d, seeds, into)];
}
