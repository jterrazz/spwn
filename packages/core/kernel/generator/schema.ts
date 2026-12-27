import { byBytes, quote } from '../call/json.ts';
import type { Described, Field, Limit, Shape } from '../schema/schema.ts';
import { roleWord } from '../schema/shape.ts';

type Plain = boolean | number | string;
type Written = Plain | readonly Written[] | { readonly [key: string]: Written };
type Keyed = Record<string, Written>;

function textOf(shape: Shape): Keyed {
    const text: Keyed = { type: 'string' };
    for (const limit of shape.limits) {
        if (limit.rule === 'does-not-fit') {
            text.pattern = limit.pattern;
        }
        if (limit.rule === 'empty-text') {
            text.minLength = limit.min;
        }
    }
    return text;
}

function listOf(shape: Shape): Keyed {
    if (shape.of === null) {
        throw new TypeError('generator: a list is described with no item');
    }
    const list: Keyed = { items: structure(shape.of), type: 'array' };
    for (const limit of shape.limits) {
        applyListLimit(list, limit);
    }
    return shape.limits.some((limit) => limit.rule === 'one-as-text')
        ? { oneOf: [structure(shape.of), list] }
        : list;
}

function mapOf(shape: Shape): Keyed {
    if (shape.of === null) {
        throw new TypeError('generator: a map is described with no value');
    }
    return {
        additionalProperties: structure(shape.of),
        propertyNames: textOf(shape),
        type: 'object',
    };
}

function applyListLimit(list: Keyed, limit: Limit): void {
    if (limit.rule === 'too-few') {
        list.minItems = limit.min;
    }
    if (limit.rule === 'twice') {
        list.uniqueItems = true;
    }
}

function propertyOf(field: Field): Keyed {
    const property = structure(field.shape);
    property.description = field.says;
    property['x-spwn-role'] = roleWord(field.role);
    if (field.presence === 'defaulted') {
        property.default = field.default === 'true';
    }
    return property;
}

function objectOf(shape: Shape, kind?: string): Keyed {
    const properties: Keyed = {};
    const required: string[] = [];
    for (const field of shape.fields) {
        properties[field.key] = propertyOf(field);
        if (field.presence === 'required') {
            required.push(field.key);
        }
    }
    if (kind !== undefined) {
        properties.kind = { const: kind };
    }
    const object: Keyed = {
        additionalProperties: false,
        description: shape.says,
        properties,
        required: kind === undefined ? required : ['kind', ...required],
        type: 'object',
    };
    if (shape.groups.length > 0) {
        object.allOf = shape.groups.map((group) => ({
            oneOf: group.arms.map((arm) => ({ required: [arm] })),
        }));
    }
    if (shape.rules.length > 0) {
        object['x-spwn-rules'] = shape.rules.map((rule) => rule.id);
    }
    return object;
}

function structure(shape: Shape): Keyed {
    switch (shape.form) {
        case 'yes-or-no': {
            return { type: 'boolean' };
        }
        case 'word': {
            return { enum: shape.words.map((word) => word.value), type: 'string' };
        }
        case 'list': {
            return listOf(shape);
        }
        case 'map': {
            return mapOf(shape);
        }
        case 'object': {
            return objectOf(shape);
        }
        default: {
            return textOf(shape);
        }
    }
}

function isList(value: Written): value is readonly Written[] {
    return Array.isArray(value);
}

function isKeyed(value: Written): value is Keyed {
    return typeof value === 'object' && !isList(value);
}

// value: the width of a line the formatter keeps whole.
const width = 100;

function writtenObject(value: Keyed, indent: string): string {
    const keys = Object.keys(value).toSorted(byBytes);
    if (keys.length === 0) {
        return '{}';
    }
    const lines = keys.map((key, at) => {
        const head = `${indent}    ${quote(key, false)}: `;
        const item = value[key] ?? '';
        const line = `${head}${written(item, `${indent}    `)}`;
        const comma = at === keys.length - 1 ? 0 : 1;
        return isList(item) && line.length + comma > width
            ? `${head}${writtenList(item, `${indent}    `, true)}`
            : line;
    });
    return `{\n${lines.join(',\n')}\n${indent}}`;
}

function writtenList(value: readonly Written[], indent: string, broken = false): string {
    const plain = !value.some((item) => isKeyed(item));
    const items = value.map((item) => written(item, `${indent}    `));
    if (plain && !broken) {
        return `[${items.join(', ')}]`;
    }
    return `[\n${items.map((item) => `${indent}    ${item}`).join(',\n')}\n${indent}]`;
}

// invariant: the text is the one a formatter leaves: keys in the order of the alphabet, an object one key a line, a
// list of plain values on one line unless that line passes the width, and a list of objects one a line.
function written(value: Written, indent: string): string {
    if (isList(value)) {
        return writtenList(value, indent);
    }
    if (isKeyed(value)) {
        return writtenObject(value, indent);
    }
    return typeof value === 'string' ? quote(value, false) : JSON.stringify(value);
}

// value: the JSON Schema of a document, written from its description: what an editor completes and checks a file
// with, and what a validator that knows nothing of this program judges it by.
// invariant: it says the structure alone: a rule across keys is named under `x-spwn-rules` and stays in the code that
// owns it, so the schema accepts every document the reading accepts, and more only by those rules.
export function jsonSchema(described: Described): string {
    const shape = described.describe();
    if (shape.form !== 'object') {
        throw new TypeError(`generator: ${described.named()} is no document: it has no keys`);
    }
    const schema: Keyed = {
        ...objectOf(shape, described.named()),
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        title: described.named(),
    };
    return `${written(schema, '')}\n`;
}
