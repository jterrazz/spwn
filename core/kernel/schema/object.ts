import { Fault, mapping, nearest, Reading, subject, text, wrong } from './node.ts';
import type { Node, Refusals, Words } from './node.ts';
import { properties } from './properties.ts';
import type { Property } from './properties.ts';
import { always, fielded, joined, shaped } from './shape.ts';
import type {
    Across,
    Choice,
    fallback,
    Field,
    Hint,
    oneOf,
    Presence,
    Shape,
    sometimes,
} from './shape.ts';
import { tree } from './tree.ts';
import { missing, reads, typeOf } from './types.ts';
import type { Bound, Read, Type } from './types.ts';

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

function bindOne(
    key: string,
    bound: Bound<unknown, Presence>,
    n: Node,
    path: string,
    r: Reading,
    into: Bind,
): boolean {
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
        r.refuse(n, joined(path, key), 'missing', `${subject(path)} has no \`${key}\``, '');
        return false;
    }
    if (bound.fallback !== undefined) {
        into.read.set(key, bound.fallback.value);
    }
    return true;
}

function grouped(
    n: Node,
    path: string,
    r: Reading,
    shape: Shape,
    has: Map<string, string[]>,
): void {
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

function strangers(
    n: Node,
    path: string,
    r: Reading,
    noun: string,
    known: readonly string[],
): void {
    for (const key of n.keys) {
        if (known.includes(key.text)) {
            continue;
        }
        const gone = joined(path, key.text).replaceAll(/\[\d+\]/gu, '');
        const hint = r.retired.find((one) => one.path === gone);
        if (hint === undefined) {
            r.refuse(
                key,
                path,
                'unknown-key',
                `\`${joined(path, key.text)}\` is no key of ${noun}`,
                nearest(key.text, known),
            );
        } else {
            r.refuse(
                key,
                '',
                `retired.${gone}`,
                `\`${joined(path, key.text)}\` is no key of ${noun} now: ${hint.says}`,
                '',
            );
        }
    }
}

function checked<T>(n: Node, path: string, r: Reading, checks: readonly Check<T>[], read: T): void {
    for (const check of checks) {
        const says = check.check(read);
        if (says !== '') {
            const [at] = n.key(check.at);
            r.refuse(at ?? n, path, `rule.${check.id}`, says, '');
        }
    }
}

function isRead<F extends Fields>(_value: object, _fields: F): _value is ReadOf<F> {
    return true;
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
            r.refuse(n, path, 'wrong-type', wrong(path, n, 'a map of keys'), '');
            return missing;
        }
        const before = r.refusals.length;
        const into: Bind = {
            has: new Map(),
            known: path === '' && r.head !== '' ? [r.head] : [],
            read: new Map(),
        };
        for (const [key, bound] of Object.entries(fields)) {
            bindOne(key, bound, n, path, r, into);
        }
        grouped(n, path, r, shape, into.has);
        strangers(n, path, r, noun, into.known);
        const read = Object.fromEntries(into.read);
        if (r.refusals.length > before || !isRead(read, fields)) {
            return missing;
        }
        checked(n, path, r, checks, read);
        return r.refusals.length > before ? missing : read;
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

// value: one kind of document: the word its file opens with, the page that lists its keys, its root, the keys it no
// longer has, each with the words it is refused with, and its own sentence for a refusal it keeps words for, or
// nothing, for the reading's own.
// invariant: a file says its kind and no number: one shape per kind is read, and a file that does not fit is told
// what to change, never rewritten.
export class Document<T> implements Described {
    readonly kind: string;
    readonly address: string;
    readonly root: Type<T>;
    readonly retired: readonly Hint[];
    readonly sentences: undefined | Words;

    constructor(given: {
        readonly address?: string;
        readonly kind: string;
        readonly retired?: readonly Hint[];
        readonly root: Type<T>;
        readonly sentences?: Words;
    }) {
        this.kind = given.kind;
        this.address = given.address ?? '';
        this.root = given.root;
        this.retired = given.retired ?? [];
        this.sentences = given.sentences;
    }

    // invariant: a key is described or retired, never both.
    whole(): Property[] {
        const listed = properties(this.kind, this.root.shape(), this.retired);
        for (const hint of this.retired) {
            if (listed.some((one) => one.path === hint.path)) {
                throw new TypeError(
                    `schema: ${this.kind}: the key \`${hint.path}\` is retired and bound: a retired key is the words of a refusal alone`,
                );
            }
        }
        return listed;
    }

    named(): string {
        return this.kind;
    }

    page(): string {
        return this.address;
    }

    describe(): Shape {
        return this.root.shape();
    }

    gone(): readonly Hint[] {
        return this.retired;
    }

    properties(): readonly Property[] {
        return this.whole();
    }

    // invariant: the kind is judged first, then every key; a reading answers the value, the tree it was read from,
    // and every refusal of the file at once, in the order of the file. The value is there only when nothing is refused.
    parse(file: string, raw: string | Uint8Array): readonly [T | undefined, Node | null, Refusals] {
        this.whole();
        const r = new Reading(file, this.address, 'kind', this.retired, this.sentences);
        const root = tree(raw, r);
        if (root === null) {
            return [undefined, null, r.sorted()];
        }
        const { noun } = this.root.shape();
        const [key, kind] = root.key('kind');
        if (root.form === mapping && kind === null) {
            r.refuse(
                root,
                '',
                'no-kind',
                `it has no \`kind\`: ${noun} opens with \`kind: ${this.kind}\``,
                '',
            );
        } else if (root.form === mapping && (kind?.form !== text || kind.text !== this.kind)) {
            r.refuse(key, '', 'other-kind', `its kind is not \`${this.kind}\``, '');
        }
        const read = this.root[reads](root, '', r);
        const refusals = r.sorted();
        return [read === missing || refusals.length > 0 ? undefined : read, root, refusals];
    }

    judge(file: string, raw: string | Uint8Array): readonly [Node | null, Refusals] {
        const [, root, refusals] = this.parse(file, raw);
        return [root, refusals];
    }
}
