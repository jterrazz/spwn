// invariant: a field that is not there, or not of the kind asked, reads as nothing; no answer is cast to a type.
export function field(value: unknown, name: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}
