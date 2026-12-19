import { fold, keys } from '../call/json.ts';

// invariant: a line of the wire is read as Go decodes it into the struct it is: a key fills the field of its name, the
// same name first, else in any case, the last key written wins, and a key no field names is passed over. A text that
// is no document is refused.
export function fieldsOf<const N extends string>(
    raw: string,
    names: readonly N[],
): Partial<Record<N, string>> {
    const written = keys(raw);
    if (written === undefined) {
        throw new TypeError('json: the line is no document');
    }
    const fields: Partial<Record<N, string>> = {};
    for (const { key, raw: value } of written) {
        const name =
            names.find((one) => one === key) ?? names.find((one) => fold(one) === fold(key));
        if (name !== undefined) {
            fields[name] = value;
        }
    }
    return fields;
}

// value: a field that holds a text, empty when it is absent or null; any other value is refused.
export function text(raw: string | undefined, name: string): string {
    const value: unknown = raw === undefined ? null : JSON.parse(raw);
    if (value !== null && typeof value !== 'string') {
        throw new TypeError(`json: the field ${name} holds no text`);
    }
    return value ?? '';
}

// value: a field that holds a yes or a no, no when it is absent or null; any other value is refused.
export function flag(raw: string | undefined, name: string): boolean {
    const value: unknown = raw === undefined ? null : JSON.parse(raw);
    if (value !== null && typeof value !== 'boolean') {
        throw new TypeError(`json: the field ${name} holds no yes or no`);
    }
    return value ?? false;
}
