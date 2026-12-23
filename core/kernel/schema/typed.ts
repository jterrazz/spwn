import { Fault } from './fault.ts';
import { mapping, sequence, text, yesNo } from './node.ts';
import type { Node } from './node.ts';
import type { Reading } from './reading.ts';
import { always, fallback, limited, oneOf, shaped, sometimes } from './shape.ts';
import type { Limit, Meaning, Presence, Role, Shape } from './shape.ts';
import { nearest, subject, wrong } from './wording.ts';

// value: what a reading answers where it refused: no value, so nothing refused is ever handed on as read.
export const missing: unique symbol = Symbol('missing');

export type Read<T> = T | typeof missing;

export const reads: unique symbol = Symbol('reads');

// value: what reads one value of T from a document and describes itself as data. The set is closed: this brick alone
// gives one, so every shape a document can take is a shape every derivation knows.
export type Type<T> = {
    readonly [reads]: (n: Node, path: string, r: Reading) => Read<T>;
    readonly shape: () => Shape;
};

export function typeOf<T>(
    shape: Shape,
    read: (n: Node, path: string, r: Reading) => Read<T>,
): Type<T> {
    return { [reads]: read, shape: () => shape };
}

type Text = { filled: boolean; fits: string; limits: Limit[]; pattern: RegExp | undefined };

export type StringRule = (t: Text) => void;

// value: the form a text takes, with the words that say it: `lowercase letters, digits and dashes`.
export function pattern(expression: string, says: string): StringRule {
    return (t) => {
        t.pattern = new RegExp(expression, 'u');
        t.fits = says;
        t.limits.push(limited('does-not-fit', { pattern: expression, says }));
    };
}

export function nonEmpty(): StringRule {
    return (t) => {
        t.filled = true;
        t.limits.push(limited('empty-text', { min: 1, says: 'never empty' }));
    };
}

export function string(...rules: readonly StringRule[]): Type<string> {
    const t: Text = { filled: false, fits: '', limits: [], pattern: undefined };
    for (const rule of rules) {
        rule(t);
    }
    return typeOf(shaped('text', { limits: t.limits }), (n, path, r) => {
        if (n.form !== text) {
            r.refuse(n, path, 'wrong-type', wrong(path, n, 'text'));
            return missing;
        }
        if (t.filled && n.text === '') {
            r.refuse(n, path, 'empty-text', `${subject(path)} is empty`);
            return missing;
        }
        if (t.pattern !== undefined && !t.pattern.test(n.text)) {
            r.refuse(n, path, 'does-not-fit', `${subject(path)} is not ${t.fits}`);
            return missing;
        }
        return n.text;
    });
}

export function bool(): Type<boolean> {
    return typeOf(shaped('yes-or-no'), (n, path, r) => {
        if (n.form !== yesNo) {
            r.refuse(n, path, 'wrong-type', wrong(path, n, '`true` or `false`'));
            return missing;
        }
        if (n.text !== 'true' && n.text !== 'false') {
            const says = `${subject(path)} is a yes or no written \`${n.text}\`: write \`true\` or \`false\``;
            r.refuse(n, path, 'wrong-type', says);
            return missing;
        }
        return n.text === 'true';
    });
}

// value: one word of a closed list, and what it means, for the page and for whoever completes a document.
export type Word<E extends string> = { readonly says: string; readonly value: E };

export function enumOf<const E extends string>(...words: readonly Word<E>[]): Type<E> {
    const meanings: Meaning[] = words.map((word) => ({ says: word.says, value: word.value }));
    const known: readonly string[] = words.map((word) => word.value);
    return typeOf(shaped('word', { words: meanings }), (n, path, r) => {
        if (n.form !== text) {
            r.refuse(n, path, 'wrong-type', wrong(path, n, 'a word'));
            return missing;
        }
        const found = words.find((word) => word.value === n.text);
        if (found !== undefined) {
            return found.value;
        }
        r.refused(
            n,
            new Fault({ path, rule: 'no-word', words: known }),
            `${subject(path)} is \`${n.text}\`, and it is one of \`${known.join('`, `')}\``,
            nearest(n.text, known),
        );
        return missing;
    });
}

export type ListRule = () => Limit;

export function atLeast(count: number): ListRule {
    return () => limited('too-few', { min: count, says: `at least ${String(count)}` });
}

// invariant: a list of words holds each word once.
export function unique(): ListRule {
    return () => limited('twice', { says: 'each once' });
}

// value: a list that also takes one item written alone, as the list of it: `apt: ripgrep` for `apt: [ripgrep]`.
export function orOne(): ListRule {
    return () => limited('one-as-text', { says: 'or one item written alone' });
}

function listLimits(n: Node, path: string, r: Reading, limits: readonly Limit[]): boolean {
    const before = r.count;
    for (const limit of limits) {
        if (limit.rule === 'too-few' && n.items.length < limit.min) {
            r.refuse(
                n,
                path,
                'too-few',
                `${subject(path)} holds ${String(n.items.length)}, and it holds ${limit.says}`,
            );
        }
        if (limit.rule === 'twice') {
            const seen = new Set<string>();
            for (const item of n.items) {
                if (item.form === text && seen.has(item.text)) {
                    r.refuse(item, path, 'twice', `${subject(path)} holds \`${item.text}\` twice`);
                }
                seen.add(item.text);
            }
        }
    }
    return r.count === before;
}

export function list<T>(of: Type<T>, ...rules: readonly ListRule[]): Type<readonly T[]> {
    const limits = rules.map((rule) => rule());
    const alone = limits.some((limit) => limit.rule === 'one-as-text');
    return typeOf(shaped('list', { limits, of: of.shape() }), (n, path, r) => {
        if (alone && n.form === text) {
            const one = of[reads](n, path, r);
            return one === missing ? missing : [one];
        }
        if (n.form !== sequence) {
            r.refuse(
                n,
                path,
                'wrong-type',
                wrong(path, n, alone ? 'a list or one text' : 'a list'),
            );
            return missing;
        }
        const read: T[] = [];
        let whole = true;
        for (const [i, item] of n.items.entries()) {
            const one = of[reads](item, `${path}[${String(i)}]`, r);
            if (one === missing) {
                whole = false;
            } else {
                read.push(one);
            }
        }
        return listLimits(n, path, r, limits) && whole ? read : missing;
    });
}

// value: keys a person names, each a text its key type holds to, and the value each holds, of one type: `accounts:
// { GITHUB_TOKEN: github }`. A key that does not fit is refused at the map, by the words its limit says; a value is read
// at the map's place in the list of its entries, `accounts[0]`, so its refusal is the map's property.
export function map<V>(key: Type<string>, of: Type<V>): Type<Readonly<Record<string, V>>> {
    const { limits } = key.shape();
    return typeOf(shaped('map', { limits, of: of.shape() }), (n, path, r) => {
        if (n.form !== mapping) {
            r.refuse(n, path, 'wrong-type', wrong(path, n, 'a map of keys'));
            return missing;
        }
        const read: Record<string, V> = {};
        let whole = true;
        for (const [i, named] of n.keys.entries()) {
            if (named.text === '' && limits.some((limit) => limit.min > 0)) {
                r.refuse(named, path, 'empty-text', `${subject(path)} names an empty key`);
                whole = false;
                continue;
            }
            const misfit = limits.find(
                (limit) => limit.pattern !== '' && !new RegExp(limit.pattern, 'u').test(named.text),
            );
            if (named.form !== text || misfit !== undefined) {
                const says = misfit?.says ?? 'a text';
                r.refuse(
                    named,
                    path,
                    'does-not-fit',
                    `${subject(path)} names \`${named.text}\`, which is not ${says}`,
                );
                whole = false;
                continue;
            }
            const held = n.items[i];
            const one = held === undefined ? missing : of[reads](held, `${path}[${String(i)}]`, r);
            if (one === missing) {
                whole = false;
            } else {
                read[named.text] = one;
            }
        }
        return whole ? read : missing;
    });
}

// value: a value that may be absent: left out of what is read when its key is not written, read when it is.
export function maybe<T>(of: Type<T>): Type<T> {
    return of;
}

// value: keys of which a document writes exactly one: a union said by its keys.
export type Group = { readonly id: string; readonly says: string };

export function exactlyOne(id: string, says: string): Group {
    return { id, says };
}

// value: one key of an object as it is declared: what it holds, whether a document must write it, what it falls
// back to and how the page writes that, the words of the page, the role, and the group it is an arm of.
export type Bound<V, P extends Presence> = {
    readonly fallback?: { readonly value: V; readonly written: string };
    readonly group?: Group;
    readonly of: Type<V>;
    readonly presence: P;
    readonly role: Role;
    readonly says: string;
};

export function required<V>(of: Type<V>, says: string, role: Role): Bound<V, typeof always> {
    return { of, presence: always, role, says };
}

// invariant: an absent optional key is left out of what is read.
export function optional<V>(of: Type<V>, says: string, role: Role): Bound<V, typeof sometimes> {
    return { of, presence: sometimes, role, says };
}

function goPrinted(value: unknown): string {
    return Array.isArray(value) ? `[${value.map(goPrinted).join(' ')}]` : String(value);
}

export function defaulted<V>(
    of: Type<V>,
    otherwise: V,
    says: string,
    role: Role,
): Bound<V, typeof fallback> {
    return {
        fallback: { value: otherwise, written: goPrinted(otherwise) },
        of,
        presence: fallback,
        role,
        says,
    };
}

export function arm<V>(
    group: Group,
    of: Type<V>,
    says: string,
    role: Role,
): Bound<V, typeof oneOf> {
    return { group, of, presence: oneOf, role, says };
}
