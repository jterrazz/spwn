import type { Described } from '../../../schema/schema.ts';
import { accepts } from './judge.ts';

type Keyed = Readonly<Record<string, unknown>>;

function keyed(value: unknown): value is Keyed {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: the values put in the place of another: one of each type, and a text no pattern or list of words expects.
const others: readonly unknown[] = [true, 7, null, '', '~ !', [], {}, ['~ !'], { '': '' }];

// value: every document one change away from the one given, at each of its places: the value there replaced, a key
// taken out or a strange one put in, an item taken out, written twice or written alone.
export function around(value: unknown): readonly unknown[] {
    const near: unknown[] = [...others];
    if (Array.isArray(value)) {
        for (const [at, item] of value.entries()) {
            near.push(value.toSpliced(at, 1), [...value, item], item);
            near.push(...around(item).map((one) => value.with(at, one)));
        }
    } else if (keyed(value)) {
        near.push({ ...value, 'a stranger': true });
        for (const [key, held] of Object.entries(value)) {
            const { [key]: _, ...without } = value;
            near.push(without, ...around(held).map((one) => ({ ...value, [key]: one })));
        }
    } else {
        near.push([value]);
    }
    return near;
}

// invariant: the reading's own word on the structure of a document, the rules across its keys left out, which the
// schema names and does not say.
export function structural(described: Described, document: unknown): boolean {
    const [, refusals] = described.judge('near.yaml', JSON.stringify(document));
    return refusals.list.every((one) => one.rule.startsWith('rule.'));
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
