import { text } from './node.ts';
import { ByHandError } from './places.ts';
import { formOf, resolve } from './resolve.ts';
import type { Style } from './scan.ts';

// value: a scalar as a caller means it: a number is written as a number, and a text always reads back as a text.
export type Worth = number | string;

const unsayable = /[\p{Cc}\p{Zl}\p{Zp}\p{Cs}\u{FEFF}\u{FFFE}\u{FFFF}]/u;
const bare = /^[\p{L}\d./_][\p{L}\d./_:@+-]*$/u;
const doubtful = new Set(['n', 'no', 'off', 'on', 'y', 'yes']);

// value: whether a text can stand without quotes, in brackets or not, for this reader and for one that takes `on` for
// a yes.
function plainly(value: string): boolean {
    return (
        bare.test(value) &&
        !value.endsWith(':') &&
        !doubtful.has(value.toLowerCase()) &&
        formOf(resolve(value)) === text
    );
}

// value: a scalar on one line in the quotes of its neighbour, or in single ones when it cannot stand without; undefined
// when one line cannot hold it.
function written(value: Worth, style: Style): string | undefined {
    if (typeof value === 'number') {
        return String(value);
    }
    if (unsayable.test(value)) {
        return undefined;
    }
    if (style === 'double') {
        return `"${value.replaceAll('\\', String.raw`\\`).replaceAll('"', String.raw`\"`)}"`;
    }
    return style !== 'single' && plainly(value) ? value : `'${value.replaceAll("'", "''")}'`;
}

export function sayable(value: Worth, style: Style, line: number): string {
    const said = written(value, style);
    if (said === undefined) {
        throw new ByHandError(line, 'the value cannot be written on one line');
    }
    return said;
}

// value: the inside of a map in braces, its first value in the quotes given.
export function pairs(
    entries: Readonly<Record<string, Worth>>,
    style: Style,
    line: number,
): string {
    return Object.entries(entries)
        .map(([key, value], at) => {
            const said = sayable(value, at === 0 ? style : 'plain', line);
            return `${sayable(key, 'plain', line)}: ${said}`;
        })
        .join(', ');
}
