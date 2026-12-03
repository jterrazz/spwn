import type { Plain } from '../schema/schema.ts';
import { byBytes, quote } from './json.ts';

function isMap(value: Plain): value is ReadonlyMap<string, Plain> {
    return value instanceof Map;
}

function numberOf(value: number): string {
    if (Number.isFinite(value)) {
        return Object.is(value, -0) ? '-0' : String(value);
    }
    const said = Number.isNaN(value) ? 'NaN' : value > 0 ? '+Inf' : '-Inf';
    throw new Error(`json: unsupported value: ${said}`);
}

// value: a plain value as Go's `json.Marshal` writes what go-yaml decoded: a map's keys sorted by their bytes, a text
// quoted with HTML escaped, an integer whole, and a float as Go writes it; a float that is no number is an error.
export function marshalPlain(value: Plain): string {
    if (value === null || typeof value === 'boolean' || typeof value === 'bigint') {
        return String(value);
    }
    if (typeof value === 'string') {
        return quote(value);
    }
    if (typeof value === 'number') {
        return numberOf(value);
    }
    if (isMap(value)) {
        const sorted = [...value.keys()].toSorted(byBytes);
        const written = sorted.map(
            (key) => `${quote(key)}:${marshalPlain(value.get(key) ?? null)}`,
        );
        return `{${written.join(',')}}`;
    }
    return `[${value.map((one) => marshalPlain(one)).join(',')}]`;
}
