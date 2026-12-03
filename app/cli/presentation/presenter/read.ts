// value: what a document holds under a key, read with no shape assumed: nothing for what is no object.
export function held(document: unknown, key: string): unknown {
    return typeof document === 'object' && document !== null && !Array.isArray(document)
        ? (Reflect.get(document, key) as unknown)
        : undefined;
}

// value: the text a document holds under a key, empty for anything else.
export function text(document: unknown, key: string): string {
    const said = held(document, key);
    return typeof said === 'string' ? said : '';
}

// value: the number a document holds under a key, zero for anything else.
export function count(document: unknown, key: string): number {
    const said = held(document, key);
    return typeof said === 'number' ? said : 0;
}

// value: whether a document holds yes under a key.
export function yes(document: unknown, key: string): boolean {
    return held(document, key) === true;
}

// value: the list a document holds under a key, empty for anything else.
export function list(document: unknown, key: string): readonly unknown[] {
    const said = held(document, key);
    return Array.isArray(said) ? (said as readonly unknown[]) : [];
}

// value: whether the value is an object, and so a document a key may be read of.
export function isDocument(value: unknown): boolean {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
