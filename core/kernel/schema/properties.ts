import { mapping, sequence, text } from './node.ts';
import type { Node } from './node.ts';
import type { Refusals } from './refusals.ts';
import { always, effect, fallback, joined, typed } from './shape.ts';
import type { Hint, Presence, Role, Shape } from './shape.ts';

// value: one supported property of a document: its path of keys, lists opened (`app.methods.cask`, empty for the
// document itself), what it holds, and every proof it owes, each by the name a case claims it with. The list of them
// is exactly what is supported: the reading refuses the rest.
export type Property = {
    readonly document: string;
    readonly limits: readonly string[];
    readonly owes: readonly string[];
    readonly path: string;
    readonly presence: Presence;
    readonly role: Role;
    readonly says: string;
    readonly type: string;
    readonly words: readonly string[];
};

type Owed = { readonly limits: string[]; readonly owes: string[]; readonly words: string[] };

// invariant: a map owes one entry and none, and each limit of its keys and of its values once, by its rule.
function mapOwed(shape: Shape): Owed {
    const found: Owed = { limits: [], owes: ['one', 'empty'], words: [] };
    for (const limit of [...shape.limits, ...(shape.of?.limits ?? [])]) {
        if (!found.owes.includes(limit.rule)) {
            found.owes.push(limit.rule);
            found.limits.push(limit.says);
        }
    }
    return found;
}

// invariant: what a property owes is read from its shape alone: its presence, each word, each limit, each key
// group, each rule and each retired key of the object it holds, and a proof on a system when it changes one.
export function owed(shape: Shape): Owed {
    if (shape.form === 'map') {
        return mapOwed(shape);
    }
    const found: Owed = { limits: [], owes: [], words: [] };
    let inner = shape;
    if (shape.form === 'list') {
        found.owes.push('one');
        if (!shape.limits.some((limit) => limit.rule === 'too-few')) {
            found.owes.push('empty');
        }
        for (const limit of shape.limits) {
            found.owes.push(limit.rule);
            found.limits.push(limit.says);
        }
        inner = shape.of ?? shape;
    }
    for (const limit of inner.limits) {
        found.owes.push(limit.rule);
        found.limits.push(limit.says);
    }
    for (const word of inner.words) {
        found.owes.push(`word.${word.value}`);
        found.words.push(word.value);
    }
    if (inner.words.length > 0) {
        found.owes.push('no-word');
    }
    if (inner.form === 'object') {
        found.owes.push('unknown-key');
        for (const group of inner.groups) {
            found.owes.push(`none.${group.id}`, `two.${group.id}`);
        }
        for (const rule of inner.rules) {
            found.owes.push(`rule.${rule.id}`);
        }
    }
    return found;
}

function presenceOwes(presence: Presence): string {
    if (presence === always) {
        return 'missing';
    }
    return presence === fallback ? 'default' : 'absent';
}

export function properties(document: string, root: Shape, retired: readonly Hint[]): Property[] {
    const listed: Property[] = [
        {
            document,
            limits: [],
            owes: [
                'no-kind',
                'other-kind',
                ...owed(root).owes,
                ...retired.map((hint) => `retired.${hint.path}`),
            ],
            path: '',
            presence: always,
            role: 0,
            says: root.says,
            type: root.noun,
            words: [],
        },
    ];
    const walk = (shape: Shape, prefix: string): void => {
        for (const field of shape.fields) {
            const found = owed(field.shape);
            const path = joined(prefix, field.key);
            listed.push({
                document,
                limits: found.limits,
                owes: [
                    'accepted',
                    'wrong-type',
                    presenceOwes(field.presence),
                    ...found.owes,
                    ...(field.role === effect ? ['effect'] : []),
                ],
                path,
                presence: field.presence,
                role: field.role,
                says: field.says,
                type: typed(field.shape),
                words: found.words,
            });
            walk(field.shape.form === 'list' ? (field.shape.of ?? field.shape) : field.shape, path);
        }
    };
    walk(root, '');
    return listed;
}

// value: the one proof no document can give: that a property changes a system, which a run on a system proves.
export const onASystem = 'effect';

function whole(obligation: string, refusals: Refusals, holds: boolean, what: string): string {
    if (refusals.length > 0) {
        return `\`${obligation}\` is proved by a document that is read whole, and this one is refused: ${refusals.list[0]?.says ?? ''}`;
    }
    return holds ? '' : `\`${obligation}\` is proved by a document ${what}`;
}

function accepts(
    path: string,
    obligation: string,
    refusals: Refusals,
    written: readonly Node[],
): string | undefined {
    if (obligation === 'accepted') {
        return whole(obligation, refusals, written.length > 0, `that writes \`${path}\``);
    }
    if (obligation === 'absent' || obligation === 'default') {
        return whole(obligation, refusals, written.length === 0, `that leaves \`${path}\` out`);
    }
    if (obligation === 'one' || obligation === 'empty') {
        const count = obligation === 'one' ? 1 : 0;
        const holds = written.some(
            (n) => (n.form === sequence || n.form === mapping) && n.items.length === count,
        );
        return whole(obligation, refusals, holds, `whose \`${path}\` holds ${String(count)}`);
    }
    if (obligation === 'one-as-text') {
        const holds = written.some((n) => n.form === text);
        return whole(obligation, refusals, holds, `that writes one item alone at \`${path}\``);
    }
    if (obligation.startsWith('word.')) {
        const word = obligation.slice('word.'.length);
        const holds = written.some((n) => n.opened().some((item) => item.text === word));
        return whole(obligation, refusals, holds, `that writes \`${word}\` at \`${path}\``);
    }
    return undefined;
}

// invariant: a case proves an obligation only when its document exercises it: a refusal owed is the refusal read, at
// that property; an acceptance owed is a document read whole, which writes the property, or leaves it out, as the
// obligation says. A claim the document does not exercise is refused in a sentence; one it exercises answers nothing.
export function exercises(
    property: Property,
    obligation: string,
    root: Node | null,
    refusals: Refusals,
): string {
    const { path } = property;
    if (!property.owes.includes(obligation)) {
        return `\`${path}\` owes no \`${obligation}\``;
    }
    if (obligation === onASystem) {
        return `\`${obligation}\` is proved on a system, never by a document alone`;
    }
    const accepted = accepts(path, obligation, refusals, root?.at(path) ?? []);
    if (accepted !== undefined) {
        return accepted;
    }
    return refusals.list.some((one) => one.rule === obligation && one.property() === path)
        ? ''
        : `\`${obligation}\` is proved by a document refused under that rule at \`${path}\`, and this one is not`;
}
