import type { Described } from '../../../schema/schema.ts';
import { accepts } from './judge.ts';

type Keyed = Readonly<Record<string, unknown>>;

function keyed(value: unknown): value is Keyed {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: the values put in the place of another: one of each type, and a text no pattern or list of words expects.
const others: readonly unknown[] = [true, 7, null, '', '~ !', [], {}, ['~ !'], { '': '' }];

// value: every list one change away: an item taken out, written twice, written alone, or changed itself.
function aroundList(items: readonly unknown[]): readonly unknown[] {
    return items.flatMap((item, at) => [
        items.toSpliced(at, 1),
        [...items, item],
        item,
        ...around(item).map((one) => items.with(at, one)),
    ]);
}

// value: every object one change away: a strange key put in, a key taken out, given a strange name, or its value
// changed itself.
function aroundKeys(value: Keyed): readonly unknown[] {
    return [
        { ...value, 'a stranger': true },
        ...Object.entries(value).flatMap(([key, held]) => {
            const { [key]: _, ...without } = value;
            return [
                without,
                { ...without, '~ !': held },
                ...around(held).map((one) => ({ ...value, [key]: one })),
            ];
        }),
    ];
}

// value: every document one change away from the one given, at each of its places: the value there replaced by one
// of each type, or changed as a list or an object is.
export function around(value: unknown): readonly unknown[] {
    if (Array.isArray(value)) {
        return [...others, ...aroundList(value)];
    }
    return [...others, ...(keyed(value) ? aroundKeys(value) : [[value]])];
}

// invariant: the reading's own word on the structure of a document, the rules across its keys left out, which the
// schema names and does not say. Given the names a schema gives, a rule it does not name is a refusal like any other.
export function structural(
    described: Described,
    document: unknown,
    named?: ReadonlySet<string>,
): boolean {
    const [, refusals] = described.judge('near.yaml', JSON.stringify(document));
    return refusals.list.every(
        ({ rule }) =>
            rule.startsWith('rule.') &&
            (named === undefined || named.has(rule.slice('rule.'.length))),
    );
}

function differs(described: Described, schema: unknown, document: unknown): boolean {
    return keyed(document) && accepts(schema, document) !== structural(described, document);
}

function size(document: unknown): number {
    return JSON.stringify(document).length;
}

// value: the smallest document the schema and the reading judge otherwise, among those given and every one smaller
// that one change at a time reaches from it; none when they agree on all.
export function witness(
    described: Described,
    schema: unknown,
    documents: readonly unknown[],
): unknown {
    const smallest = (among: readonly unknown[]): unknown =>
        among
            .filter((one) => differs(described, schema, one))
            .toSorted((a, b) => size(a) - size(b))
            .at(0);
    let found = smallest(documents);
    while (found !== undefined) {
        const under = size(found);
        const less = smallest(around(found).filter((one) => size(one) < under));
        if (less === undefined) {
            return found;
        }
        found = less;
    }
    return undefined;
}
