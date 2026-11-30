// invariant: a field that is not there, or not of the kind asked, reads as nothing; no answer is cast to a type.
export function field(value: unknown, name: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}

/** The words of a field, or none. */
export function worded(value: unknown, name: string): string {
    const words = field(value, name);
    return typeof words === 'string' ? words : '';
}

/** The number of a field, or `undefined` when the answer holds none: a number that is not there is never a zero. */
export function counted(value: unknown, name: string): number | undefined {
    const count = field(value, name);
    return typeof count === 'number' ? count : undefined;
}

/** The rows of a field, or none. */
export function rowed(value: unknown, name: string): readonly unknown[] {
    const rows = field(value, name);
    return Array.isArray(rows) ? rows : [];
}
