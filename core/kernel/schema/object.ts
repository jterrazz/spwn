import { Fault } from './fault.ts';
import { mapping } from './node.ts';
import type { Node } from './node.ts';
import type { Property } from './properties.ts';
import type { Reading } from './reading.ts';
import type { Refusals } from './refusals.ts';
import { always, fallback, fielded, joined, shaped } from './shape.ts';
import type { Across, Choice, Field, Hint, oneOf, Presence, Shape, sometimes } from './shape.ts';
import { missing, reads, typeOf } from './types.ts';
import type { Bound, Read, Type } from './types.ts';
import { nearest, subject, wrong } from './wording.ts';

// value: the keys an object declares, each bound to what it holds, in the order a document lists them.
export type Fields = Readonly<Record<string, Bound<unknown, Presence>>>;

type Held<B> = B extends Bound<infer V, Presence> ? V : never;

type Present<F extends Fields> = {
    readonly [
        K in keyof F as F[K]['presence'] extends typeof always | typeof fallback ? K : never
    ]: Held<F[K]>;
};

type Absent<F extends Fields> = {
    readonly [
        K in keyof F as F[K]['presence'] extends typeof oneOf | typeof sometimes ? K : never
    ]?: Held<F[K]>;
};

type Flat<T> = { [K in keyof T]: T[K] };

// value: what an object reads, inferred from the keys it declares, so a declaration and what reads it cannot
// disagree: a key a document must write, or that falls back, is always there; an optional key and an arm of a group
// may be absent.
export type ReadOf<F extends Fields> = Flat<Absent<F> & Present<F>>;

// value: a rule across the keys of one object: its name, the key its refusal points at, and the check, which answers
// the sentence of the refusal or nothing.
export type Check<T> = {
    readonly at: string;
    readonly check: (read: T) => string;
    readonly id: string;
};

export function rule<T>(id: string, at: string, check: (read: T) => string): Check<T> {
    return { at, check, id };
}

function described(
    noun: string,
    says: string,
    fields: Fields,
    checks: readonly Check<never>[],
): Shape {
    const groups = new Map<string, Choice>();
    const listed: Field[] = [];
    for (const [key, bound] of Object.entries(fields)) {
        if (/^\d+$/u.test(key)) {
            throw new TypeError(
                `schema: ${noun}: the key \`${key}\` is a number, which an object does not keep in its place`,
            );
        }
        const group = bound.group?.id ?? '';
        if (bound.group !== undefined) {
            const arms = [...(groups.get(group)?.arms ?? []), key];
            groups.set(group, { arms, id: group, says: bound.group.says });
        }
        listed.push(
            fielded(key, bound.of.shape(), bound.presence, {
                default: bound.fallback?.written ?? '',
                group,
                role: bound.role,
                says: bound.says,
            }),
        );
    }
    const rules: Across[] = checks.map((check) => ({ at: check.at, id: check.id }));
    return shaped('object', { fields: listed, groups: [...groups.values()], noun, rules, says });
}

type Bind = {
    readonly has: Map<string, string[]>;
    readonly known: string[];
    readonly read: Map<string, unknown>;
};

type Site = {
    readonly n: Node;
    readonly path: string;
    readonly r: Reading;
};

function bindOne(key: string, bound: Bound<unknown, Presence>, site: Site, into: Bind): boolean {
    const { n, path, r } = site;
    into.known.push(key);
    const [, held] = n.key(key);
    if (held !== null) {
        if (bound.group !== undefined) {
            into.has.set(bound.group.id, [...(into.has.get(bound.group.id) ?? []), key]);
        }
        const one = bound.of[reads](held, joined(path, key), r);
        into.read.set(key, one);
        return one !== missing;
    }
    if (bound.presence === always) {
        r.refuse(n, joined(path, key), 'missing', `${subject(path)} has no \`${key}\``);
        return false;
    }
    if (bound.fallback !== undefined) {
        into.read.set(key, bound.fallback.value);
    }
    return true;
}

function grouped(site: Site, shape: Shape, has: Map<string, string[]>): void {
    const { n, path, r } = site;
    for (const group of shape.groups) {
        const written = has.get(group.id) ?? [];
        if (written.length === 0) {
            r.refused(
                n,
                new Fault({ arms: group.arms, path, rule: `none.${group.id}` }),
                `${subject(path)} ${group.says}, and it has none`,
                '',
            );
        } else if (written.length > 1) {
            const [at] = n.key(written[1] ?? '');
            r.refused(
                at,
                new Fault({ arms: group.arms, has: written, path, rule: `two.${group.id}` }),
                `${subject(path)} ${group.says}, and it has \`${written.join('` and `')}\``,
                '',
            );
        }
    }
}

function strangers(site: Site, noun: string, known: readonly string[]): void {
    const { n, path, r } = site;
    for (const key of n.keys) {
        if (known.includes(key.text)) {
            continue;
        }
        const gone = joined(path, key.text).replaceAll(/\[\d+\]/gu, '');
        const hint = r.retired.find((one) => one.path === gone);
        if (hint === undefined) {
            r.refused(
                key,
                new Fault({ path, rule: 'unknown-key' }),
                `\`${joined(path, key.text)}\` is no key of ${noun}`,
                nearest(key.text, known),
            );
        } else {
            r.refuse(
                key,
                '',
                `retired.${gone}`,
                `\`${joined(path, key.text)}\` is no key of ${noun} now: ${hint.says}`,
            );
        }
    }
}

function checked<T>(site: Site, checks: readonly Check<T>[], read: T): void {
    const { n, path, r } = site;
    for (const check of checks) {
        const says = check.check(read);
        if (says !== '') {
            const [at] = n.key(check.at);
            r.refuse(at ?? n, path, `rule.${check.id}`, says);
        }
    }
}

// invariant: what is handed as read holds every key its declaration always holds: a key a document must write, and
// a key that falls back.
function isRead<F extends Fields>(value: object, fields: F): value is ReadOf<F> {
    return Object.entries(fields).every(
        ([key, bound]) =>
            (bound.presence !== always && bound.presence !== fallback) || Object.hasOwn(value, key),
    );
}

// invariant: an object is its keys, each bound once in its declaration, and what it reads is inferred from them, so
// a key has no second name and what reads it cannot ask a key the declaration does not hold. A rule across its keys
// runs only on an object read whole.
export function object<const F extends Fields>(
    noun: string,
    says: string,
    fields: F,
    ...checks: readonly Check<ReadOf<F>>[]
): Type<ReadOf<F>> {
    const shape = described(noun, says, fields, checks);
    return typeOf(shape, (n, path, r): Read<ReadOf<F>> => {
        if (n.form !== mapping) {
            r.refuse(n, path, 'wrong-type', wrong(path, n, 'a map of keys'));
            return missing;
        }
        const before = r.count;
        const into: Bind = {
            has: new Map(),
            known: path === '' && r.head !== '' ? [r.head] : [],
            read: new Map(),
        };
        const site: Site = { n, path, r };
        for (const [key, bound] of Object.entries(fields)) {
            bindOne(key, bound, site, into);
        }
        grouped(site, shape, into.has);
        strangers(site, noun, into.known);
        const read = Object.fromEntries(into.read);
        if (r.count > before || !isRead(read, fields)) {
            return missing;
        }
        checked(site, checks, read);
        return r.count > before ? missing : read;
    });
}

// value: a document as the tools that derive from it see it, whatever value it reads.
export type Described = {
    readonly describe: () => Shape;
    readonly gone: () => readonly Hint[];
    readonly judge: (file: string, raw: string | Uint8Array) => readonly [Node | null, Refusals];
    readonly named: () => string;
    readonly page: () => string;
    readonly properties: () => readonly Property[];
};
