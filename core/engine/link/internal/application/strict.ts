import { fieldsOf, parsed } from '../../../../kernel/channel/strict.ts';
import type { Value } from '../../../../kernel/channel/strict.ts';
import { always } from '../../../../kernel/schema/shape.ts';
import type { Shape } from '../../../../kernel/schema/shape.ts';

const number = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/u;

function isNull(value: Value): boolean {
    return value.kind === 'scalar' && value.raw === 'null';
}

function scalar(value: Value, at: string, wanted: string, fits: (raw: string) => boolean): void {
    if (value.kind !== 'scalar' || !fits(value.raw)) {
        throw new Error(`json: ${at} is not ${wanted}`);
    }
}

function opened(value: Value, at: string, of: null | Shape): void {
    if (value.kind === 'array') {
        for (const item of value.items) {
            held(item, `${at}[]`, of);
        }
        return;
    }
    throw new Error(`json: ${at} is not a list`);
}

function keyed(value: Value, at: string, of: null | Shape): void {
    if (value.kind !== 'object') {
        throw new Error(`json: ${at} is not a map`);
    }
    for (const entry of value.entries) {
        held(entry.value, `${at}.${entry.key}`, of);
    }
}

function document(value: Value, at: string, shape: Shape): void {
    if (value.kind !== 'object') {
        throw new Error(`json: ${at} is not a document`);
    }
    if (shape.limits.some((one) => one.rule === 'again')) {
        return;
    }
    const fields = fieldsOf(
        value,
        shape.fields.map((one) => one.key),
        at,
    );
    for (const field of shape.fields) {
        const inner = fields.get(field.key);
        if (inner !== undefined) {
            held(inner, `${at}.${field.key}`, field.shape);
        }
    }
}

function variant(value: Value, at: string, shape: Shape): void {
    const fits = shape.fields.some((arm) => {
        try {
            document(value, at, arm.shape);
            return true;
        } catch {
            return false;
        }
    });
    if (!fits) {
        throw new Error(`json: ${at} is none of the variants it may be`);
    }
}

// invariant: a value holds its shape as Go's strict decoder reads it into the type the shape describes: a key the
// document does not name refuses it, a value of another kind refuses it, a key left out or a null is the empty value. A
// document held again inside itself is held to be a document alone.
function held(value: Value, at: string, shape: null | Shape): void {
    if (shape === null || isNull(value)) {
        return;
    }
    switch (shape.form) {
        case 'any': {
            return;
        }
        case 'text':
        case 'word': {
            scalar(value, at, 'a text', (raw) => raw.startsWith('"'));
            return;
        }
        case 'number': {
            scalar(value, at, 'a number', (raw) => number.test(raw));
            return;
        }
        case 'yes-or-no': {
            scalar(value, at, 'a yes or no', (raw) => raw === 'true' || raw === 'false');
            return;
        }
        case 'list': {
            opened(value, at, shape.of);
            return;
        }
        case 'map': {
            keyed(value, at, shape.of);
            return;
        }
        case 'object': {
            document(value, at, shape);
            return;
        }
        case 'one-of': {
            variant(value, at, shape);
            return;
        }
        default: {
            throw new Error(`json: ${at} is of a form no reader knows: ${shape.form}`);
        }
    }
}

// invariant: one JSON value, nothing after it, holding the shape its call declared: what the mark promised.
export function strict(written: string, shape: Shape): void {
    held(parsed(written), 'the answer', shape);
}

function record(value: unknown): Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value))
        : {};
}

// invariant: a document read strictly is the value its shape describes. A field the shape always holds, left out or
// null, is the empty value of its shape, as Go's strict decoder fills it: an empty text, zero, no, an empty list or
// map, a document of the empty values of its fields. A field that may be left out, left out or null, stays absent: the
// other Mac did not say it, and an empty value would read as said.
export function filled(value: unknown, shape: null | Shape): unknown {
    if (shape === null) {
        return value;
    }
    switch (shape.form) {
        case 'text':
        case 'word': {
            return typeof value === 'string' ? value : '';
        }
        case 'number': {
            return typeof value === 'number' ? value : 0;
        }
        case 'yes-or-no': {
            return typeof value === 'boolean' ? value : false;
        }
        case 'list': {
            return Array.isArray(value) ? value.map((item: unknown) => filled(item, shape.of)) : [];
        }
        case 'map': {
            return Object.fromEntries(
                Object.entries(record(value)).map(([key, item]) => [key, filled(item, shape.of)]),
            );
        }
        case 'object': {
            const entries = record(value);
            return shape.limits.some((one) => one.rule === 'again')
                ? entries
                : Object.fromEntries(
                      shape.fields
                          .filter(
                              ({ key, presence }) =>
                                  presence === always || (entries[key] ?? null) !== null,
                          )
                          .map(({ key, shape: of }) => [key, filled(entries[key], of)]),
                  );
        }
        default: {
            return value;
        }
    }
}
