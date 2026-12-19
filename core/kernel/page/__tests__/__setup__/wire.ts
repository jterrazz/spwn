// value: a value as data off the wire holds it, with fields its own types refuse.
export function off<T extends object>(value: T, fields: Readonly<Record<string, unknown>>): T {
    return Object.assign(value, fields);
}
