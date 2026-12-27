import { always, fallback, joined, typed } from './shape.ts';
import type { Across, Choice, Field, Limit, Meaning, Shape } from './shape.ts';
import { subject } from './wording.ts';

// value: what differs, as a closed list of words.
export type Difference =
    | 'arm-added'
    | 'arm-removed'
    | 'default'
    | 'form'
    | 'key-added'
    | 'key-removed'
    | 'limit-added'
    | 'limit-changed'
    | 'limit-removed'
    | 'made-optional'
    | 'made-required'
    | 'rule-added'
    | 'rule-removed'
    | 'variant-added'
    | 'variant-removed'
    | 'word-added'
    | 'word-removed';

// value: one difference between two descriptions of a document, at the path of keys it is found, with what it does
// to a document written for either side: `older` whether a document written for the description before is still read
// by the one after, `newer` whether a document written for the one after is still read by the one before.
export type Change = {
    readonly is: string;
    readonly newer: boolean;
    readonly older: boolean;
    readonly path: string;
    readonly was: string;
    readonly what: Difference;
};

// value: a change breaks when a document written for one side is no longer read by the other.
export function breaks(change: Change): boolean {
    return !change.older || !change.newer;
}

const sentences: Record<Difference, (at: string, c: Change) => string> = {
    'arm-added': (at, c) => `${at} may be written with \`${c.is}\``,
    'arm-removed': (at, c) => `${at} may no longer be written with \`${c.was}\``,
    default: (at, c) => `${at} defaulted to \`${c.was}\`, and defaults to \`${c.is}\``,
    form: (at, c) => `${at} was ${c.was}, and is ${c.is}`,
    'key-added': (at, c) => `${at} is added, ${c.is}`,
    'key-removed': (at, c) => `${at} is removed; it was ${c.was}`,
    'limit-added': (at, c) => `${at} is held to ${c.is}`,
    'limit-changed': (at, c) => `${at} was held to ${c.was}, and is held to ${c.is}`,
    'limit-removed': (at, c) => `${at} is no longer held to ${c.was}`,
    'made-optional': (at) => `${at} was required, and is optional`,
    'made-required': (at) => `${at} was optional, and is required`,
    'rule-added': (at, c) => `${at} is held to the rule \`${c.is}\``,
    'rule-removed': (at, c) => `${at} is no longer held to the rule \`${c.was}\``,
    'variant-added': (at, c) => `${at} may be the variant \`${c.is}\``,
    'variant-removed': (at, c) => `${at} may no longer be the variant \`${c.was}\``,
    'word-added': (at, c) => `${at} takes the word \`${c.is}\``,
    'word-removed': (at, c) => `${at} no longer takes the word \`${c.was}\``,
};

// value: the change as a person reads it, at its key.
export function says(change: Change): string {
    return sentences[change.what](subject(change.path), change);
}

type Add = (change: Omit<Change, 'path'>) => void;

function adder(changes: Change[], path: string): Add {
    return (change) => {
        changes.push({ ...change, path });
    };
}

function limitSaid(limit: Limit): string {
    if (limit.pattern !== '') {
        return `\`${limit.pattern}\``;
    }
    return limit.min > 0 ? `${limit.rule} ${String(limit.min)}` : limit.rule;
}

function limits(add: Add, before: readonly Limit[], after: readonly Limit[]): void {
    for (const now of after) {
        const was = before.find((one) => one.rule === now.rule);
        if (was === undefined) {
            add({ is: limitSaid(now), newer: true, older: false, was: '', what: 'limit-added' });
        } else if (was.pattern !== now.pattern || was.min !== now.min) {
            add({
                is: limitSaid(now),
                newer: false,
                older: false,
                was: limitSaid(was),
                what: 'limit-changed',
            });
        }
    }
    for (const old of before) {
        if (!after.some((one) => one.rule === old.rule)) {
            add({ is: '', newer: false, older: true, was: limitSaid(old), what: 'limit-removed' });
        }
    }
}

function values(words: readonly Meaning[]): string[] {
    return words.map((word) => word.value);
}

function wordsOf(add: Add, before: readonly Meaning[], after: readonly Meaning[]): void {
    const was = values(before);
    const is = values(after);
    for (const word of is.filter((one) => !was.includes(one))) {
        add({ is: word, newer: false, older: true, was: '', what: 'word-added' });
    }
    for (const word of was.filter((one) => !is.includes(one))) {
        add({ is: '', newer: true, older: false, was: word, what: 'word-removed' });
    }
}

function armsOf(groups: readonly Choice[]): string[] {
    return groups.flatMap((group) => group.arms.map((one) => `${group.id}.${one}`));
}

function armWord(arm: string): string {
    return arm.slice(arm.indexOf('.') + 1);
}

function arms(add: Add, before: readonly Choice[], after: readonly Choice[]): void {
    const was = armsOf(before);
    const is = armsOf(after);
    for (const arm of is.filter((one) => !was.includes(one))) {
        add({ is: armWord(arm), newer: false, older: true, was: '', what: 'arm-added' });
    }
    for (const arm of was.filter((one) => !is.includes(one))) {
        add({ is: '', newer: true, older: false, was: armWord(arm), what: 'arm-removed' });
    }
}

function rules(add: Add, before: readonly Across[], after: readonly Across[]): void {
    for (const rule of after.filter((one) => !before.some((other) => other.id === one.id))) {
        add({ is: rule.id, newer: true, older: false, was: '', what: 'rule-added' });
    }
    for (const rule of before.filter((one) => !after.some((other) => other.id === one.id))) {
        add({ is: '', newer: false, older: true, was: rule.id, what: 'rule-removed' });
    }
}

function byBytes(one: string, other: string): number {
    const a = Buffer.from(one);
    const b = Buffer.from(other);
    return Buffer.compare(a, b);
}

function keysOf(before: readonly Field[], after: readonly Field[]): string[] {
    return [...new Set([...before, ...after].map((one) => one.key))].toSorted(byBytes);
}

function presented(one: Field): string {
    return `${typed(one.shape)}, ${one.presence}`;
}

function presence(changes: Change[], at: string, old: Field, now: Field): void {
    const add = adder(changes, at);
    if (old.presence !== always && now.presence === always) {
        add({
            is: now.presence,
            newer: true,
            older: false,
            was: old.presence,
            what: 'made-required',
        });
    } else if (old.presence === always && now.presence !== always) {
        add({
            is: now.presence,
            newer: false,
            older: true,
            was: old.presence,
            what: 'made-optional',
        });
    } else if (
        old.presence === fallback &&
        now.presence === fallback &&
        old.default !== now.default
    ) {
        add({ is: now.default, newer: false, older: false, was: old.default, what: 'default' });
    }
}

function variants(changes: Change[], path: string, before: Shape, after: Shape): void {
    const add = adder(changes, path);
    for (const word of keysOf(before.fields, after.fields)) {
        const old = before.fields.find((one) => one.key === word);
        const now = after.fields.find((one) => one.key === word);
        if (old === undefined) {
            add({ is: word, newer: false, older: true, was: '', what: 'variant-added' });
        } else if (now === undefined) {
            add({ is: '', newer: true, older: false, was: word, what: 'variant-removed' });
        } else {
            differ(changes, joined(path, word), old.shape, now.shape);
        }
    }
}

function keys(changes: Change[], path: string, before: Shape, after: Shape): void {
    for (const key of keysOf(before.fields, after.fields)) {
        const old = before.fields.find((one) => one.key === key);
        const now = after.fields.find((one) => one.key === key);
        const at = joined(path, key);
        if (old === undefined && now !== undefined) {
            changes.push({
                is: presented(now),
                newer: false,
                older: now.presence !== always,
                path: at,
                was: '',
                what: 'key-added',
            });
        } else if (now === undefined && old !== undefined) {
            changes.push({
                is: '',
                newer: old.presence !== always,
                older: false,
                path: at,
                was: presented(old),
                what: 'key-removed',
            });
        } else if (old !== undefined && now !== undefined) {
            presence(changes, at, old, now);
            differ(changes, at, old.shape, now.shape);
        }
    }
}

function differ(changes: Change[], path: string, before: Shape, after: Shape): void {
    const add = adder(changes, path);
    if (before.form !== after.form) {
        add({ is: typed(after), newer: false, older: false, was: typed(before), what: 'form' });
        return;
    }
    limits(add, before.limits, after.limits);
    wordsOf(add, before.words, after.words);
    if (before.of !== null && after.of !== null) {
        differ(changes, path, before.of, after.of);
    }
    if (before.form === 'one-of') {
        variants(changes, path, before, after);
        return;
    }
    if (before.form !== 'object') {
        return;
    }
    keys(changes, path, before, after);
    arms(add, before.groups, after.groups);
    rules(add, before.rules, after.rules);
}

// invariant: two descriptions are compared by what a document can write, never by the words that describe it: a
// sentence, the noun of an object, the order of the keys and a role change nothing; every other difference is one
// change, found in the order of the keys, each classified in the two directions a document can travel.
export function diff(before: Shape, after: Shape): Change[] {
    const changes: Change[] = [];
    differ(changes, '', before, after);
    return changes;
}

// value: the change report of two descriptions: how many changes, how many break, then each change with what it does
// to a document of either side; two descriptions that do not differ say so in one line.
export function report(changes: readonly Change[]): string {
    if (changes.length === 0) {
        return 'no change\n';
    }
    const breaking = changes.filter(breaks).length;
    const lines = changes.map((c) => {
        const older = c.older ? 'read' : 'refused';
        const newer = c.newer ? 'read' : 'refused';
        return `- ${says(c)}: a document written before is ${older} after; one written after is ${newer} before\n`;
    });
    return `${String(changes.length)} changes, ${String(breaking)} breaking\n${lines.join('')}`;
}
