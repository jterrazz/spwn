export type Fields = Readonly<Record<string, unknown>>;

function isFields(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// value: a declaration of YAML read as its fields; a file that is not there is none, and one that does not read holds
// no field.
export function parsed(text: string | undefined): Fields | undefined {
    if (text === undefined) {
        return undefined;
    }
    try {
        const value: unknown = Bun.YAML.parse(text);
        return isFields(value) ? value : {};
    } catch {
        return {};
    }
}

// value: a manifest of JSON read as its fields, or none when it does not read.
export function manifestOf(text: string | undefined): Fields | undefined {
    if (text === undefined) {
        return undefined;
    }
    try {
        const value: unknown = JSON.parse(text);
        return isFields(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

export function textOf(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

export function listOf(value: unknown): readonly string[] {
    return Array.isArray(value) ? value.map((item: unknown) => textOf(item)) : [];
}

export function fieldOf(value: unknown, key: string): unknown {
    return isFields(value) ? value[key] : undefined;
}

export function keysOf(value: unknown): readonly string[] {
    return isFields(value) ? Object.keys(value) : [];
}
