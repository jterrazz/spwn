import type { Change } from './amend.ts';
import { amend } from './amend.ts';
import { changedText, fields, firstText } from './draft-lines.ts';
import type { Fields } from './draft-lines.ts';
import { ByHandError } from './places.ts';
import type { Plain } from './values.ts';
import { plain } from './values.ts';

function projected(value: Plain): unknown {
    if (typeof value === 'bigint') {
        const count = Number(value);
        if (!Number.isSafeInteger(count)) {
            throw new RangeError('This integer is outside the editable range.');
        }
        return count;
    }
    if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new RangeError('This number is outside the editable range.');
    }
    if (Array.isArray(value)) {
        return value.map(projected);
    }
    if (value instanceof Map) {
        const entries: ReadonlyMap<string, Plain> = value;
        return Object.fromEntries([...entries].map(([key, v]) => [key, projected(v)]));
    }
    return value;
}

// invariant: the editor gets a copy it can represent without rounding numbers, using the same reading as the engine.
export function readDraft(source: string): unknown {
    if (!source.isWellFormed()) {
        throw new Error('It holds half a character.');
    }
    return projected(plain(source, 'refusing'));
}

// invariant: maps ignore field order. Lists preserve the order chosen by the author.
export function sameDraft(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) {
        return true;
    }
    if (Array.isArray(a) && Array.isArray(b)) {
        return a.length === b.length && a.every((item: unknown, i) => sameDraft(item, b[i]));
    }
    if (!fields(a) || !fields(b)) {
        return false;
    }
    return (
        Object.keys(a).length === Object.keys(b).length &&
        Object.keys(a).every((k) => Object.hasOwn(b, k) && sameDraft(a[k], b[k]))
    );
}

function amendOne(raw: string, change: Change): string {
    const edited = amend(raw, change);
    if (edited.kind === 'refused') {
        throw new ByHandError(edited.line, edited.says);
    }
    return edited.text;
}

function named(items: readonly unknown[]): Map<string, unknown> {
    const names = new Map<string, unknown>();
    for (const entry of items) {
        const name = fields(entry) ? entry.name : entry;
        if (typeof name !== 'string' || names.has(name)) {
            throw new Error('Each list entry needs a unique name.');
        }
        names.set(name, entry);
    }
    return names;
}

function changedItem(
    raw: string,
    key: string,
    { member, old, value }: { member: string; old: unknown; value: unknown },
): string {
    if (fields(old) && fields(value)) {
        const keys = Object.keys(value).filter((k) => !sameDraft(old[k], value[k]));
        const [field] = keys;
        if (keys.length === 1 && field !== undefined && Object.hasOwn(old, field)) {
            return changedText(raw, { key, member, field, value: value[field] });
        }
    }
    return changedText(raw, { key, member, value });
}

function list(
    raw: string,
    key: string,
    start: readonly unknown[],
    end: readonly unknown[],
): string {
    const before = named(start);
    const after = named(end);
    let source = raw;
    for (const item of before.keys()) {
        if (!after.has(item)) {
            source = amendOne(source, { does: 'drop', by: 'name', item, key });
        }
    }
    for (const [member, value] of after) {
        const old = before.get(member);
        if (sameDraft(old, value)) {
            continue;
        }
        if (old === undefined) {
            source = amendOne(source, { does: 'add', by: 'name', item: member, key });
            if (typeof value === 'string') {
                continue;
            }
        }
        source = changedItem(source, key, { member, old, value });
    }
    return source;
}

function nested(raw: string, within: string, a: Fields, b: Fields): string {
    let source = raw;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        const value = Object.hasOwn(b, key) ? b[key] : undefined;
        if (sameDraft(value, a[key])) {
            continue;
        }
        if (value === undefined) {
            source = changedText(source, { within, key });
        } else if (typeof value === 'number' || typeof value === 'string') {
            source = amendOne(source, { does: 'set', key, value, within });
        } else {
            throw new Error('Edit this nested value in YAML.');
        }
    }
    return source;
}

function fieldText(raw: string, key: string, old: unknown, value: unknown): string {
    if (sameDraft(old, value)) {
        return raw;
    }
    if (Array.isArray(old) && Array.isArray(value)) {
        return list(raw, key, old, value);
    }
    if (fields(old) && fields(value)) {
        return nested(raw, key, old, value);
    }
    if (typeof value === 'number' || typeof value === 'string') {
        return amendOne(raw, { does: 'set', key, value });
    }
    return changedText(raw, { key, value });
}

function revised(raw: string, after: Fields): string {
    const before = readDraft(raw);
    if (!fields(before)) {
        throw new Error('Choose a document with named fields.');
    }
    let source = raw;
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const value = Object.hasOwn(after, key) ? after[key] : undefined;
        source = fieldText(source, key, before[key], value);
    }
    return source;
}

// invariant: edits have no side effects. An ambiguous position or a result differing from the intended document refuses the whole edit.
export function draftText(source: string | undefined, after: Fields): string {
    try {
        const result = source === undefined ? firstText(after) : revised(source, after);
        if (!sameDraft(readDraft(result), after)) {
            throw new Error('The result differs from the intended values. Edit it in YAML.');
        }
        return result;
    } catch (error) {
        if (error instanceof ByHandError) {
            throw new TypeError(`Line ${error.line} · ${error.message}. Edit in YAML.`, {
                cause: error,
            });
        }
        throw error;
    }
}
