import { isAlias, isMap, isScalar, isSeq } from 'yaml';
import type { Pair, Scalar, YAMLError, YAMLMap } from 'yaml';

import { viewOf } from './view.ts';

export type Found = readonly [number, string];

export const none: Found = [0, ''];

export function lineOf(source: string, offset: number): number {
    let line = 1;
    for (let i = 0; i < offset && i < source.length; i++) {
        line += source[i] === '\n' ? 1 : 0;
    }
    return line;
}

// value: what go-yaml reads otherwise than the parser in a plain word inside brackets: a `?` that opens it, which
// go-yaml takes for the mark of a key, and a `:` right after it and before `,`, `]` or `}`, which go-yaml keeps in
// the word. The port refuses both (`specs/port/divergences.md`, "The schema").
function bracketed(source: string, range: readonly [number, number, number]): string {
    const opens = source[range[0]] === '?';
    const closes = source[range[1]] === ':' && ',]}'.includes(source[range[1] + 1] ?? '');
    return opens || closes
        ? 'a word inside brackets that opens with `?` or ends with `:` is read otherwise by go-yaml'
        : '';
}

export function escaped(written: string): string {
    for (let i = 0; i < written.length; i++) {
        if (written[i] !== '\\') {
            continue;
        }
        const next = written[i + 1] ?? '';
        if (next === '/') {
            return 'found unknown escape character';
        }
        const width = next === 'u' ? 4 : next === 'U' ? 8 : 0;
        const code = width === 0 ? -1 : Number.parseInt(written.slice(i + 2, i + 2 + width), 16);
        if ((code >= 0xd8_00 && code <= 0xdf_ff) || code > 0x10_ff_ff) {
            return 'found invalid Unicode character escape code';
        }
        i++;
    }
    return '';
}

function scalarFault(
    source: string,
    yaml: Scalar,
    range: readonly [number, number, number],
    flow: boolean,
): string {
    const written = source.slice(range[0], range[1]);
    const inQuotes = yaml.type === 'QUOTE_DOUBLE' || yaml.type === 'QUOTE_SINGLE';
    if (inQuotes && !flow && /[\n\r]/u.test(written)) {
        return 'a quoted text that spans lines outside brackets is read otherwise by go-yaml';
    }
    if (yaml.type === 'QUOTE_DOUBLE') {
        return escaped(written);
    }
    return flow && yaml.type === 'PLAIN' ? bracketed(source, range) : '';
}

function pairFault(source: string, yaml: YAMLMap, pair: Pair): Found {
    const end = viewOf(pair.key).range?.[1] ?? -1;
    const colon = end < 0 ? -1 : source.indexOf(':', end);
    if (yaml.flow === true && colon >= 0 && /[\n\r]/u.test(source.slice(end, colon))) {
        return [lineOf(source, end), "did not find expected ',' or '}'"];
    }
    return none;
}

function ownFault(source: string, yaml: unknown, flow: boolean): Found {
    const view = viewOf(yaml);
    const named = isAlias(yaml) ? yaml.source : (view.anchor ?? '');
    if (named !== '' && !/^[\w-]+$/u.test(named)) {
        return [
            lineOf(source, view.range?.[0] ?? 0),
            'an anchor named by more than letters, digits, `-` and `_` is read otherwise by go-yaml',
        ];
    }
    if (isScalar(yaml) && view.range !== null) {
        const found = scalarFault(source, yaml, view.range, flow);
        return found === '' ? none : [lineOf(source, view.range[0]), found];
    }
    return none;
}

// value: the scalars written between double quotes, each refused for an escape go-yaml does not know (`\/`) or a code
// that is no character (a surrogate, or past `U+10FFFF`), as the oracle refuses them; and the plain words inside
// brackets go-yaml reads otherwise.
export function escapes(source: string, yaml: unknown, flow: boolean): Found {
    if (yaml === null) {
        return none;
    }
    const own = ownFault(source, yaml, flow);
    if (own[1] !== '') {
        return own;
    }
    if (isSeq(yaml)) {
        for (const item of yaml.items) {
            const found = escapes(source, item, flow || yaml.flow === true);
            if (found[1] !== '') {
                return found;
            }
        }
    }
    if (isMap(yaml)) {
        for (const pair of yaml.items) {
            const found = [
                pairFault(source, yaml, pair),
                escapes(source, pair.key, flow || yaml.flow === true),
                escapes(source, pair.value, flow || yaml.flow === true),
            ].find((one) => one[1] !== '');
            if (found !== undefined) {
                return found;
            }
        }
    }
    return none;
}

// value: the words of a parse that failed: go-yaml's own where a test of the oracle pins them, and the parser's
// otherwise (a row of `specs/port/divergences.md`), with the line of the oracle where it is known.
export function failed(source: string, error: YAMLError): Found {
    const offset = error.pos[0];
    const line = lineOf(source, offset);
    const flow = /^Flow (?<kind>sequence|mapping)/u.exec(error.message)?.groups?.kind;
    if ((error.code === 'MISSING_CHAR' || error.code === 'BAD_INDENT') && flow !== undefined) {
        const opening = flow === 'sequence' ? '[' : '{';
        const closer = flow === 'sequence' ? ']' : '}';
        const opened = lineOf(source, source.lastIndexOf(opening, offset));
        return [Math.max(1, opened - 1), `did not find expected ',' or '${closer}'`];
    }
    if (error.message.startsWith('Comments must be separated')) {
        return [line, 'a `#` that follows a word with no blank is read otherwise by go-yaml'];
    }
    if (error.code === 'BAD_DQ_ESCAPE') {
        const escape = source.lastIndexOf('\\', offset);
        const said = escaped(source.slice(escape, escape + 10));
        return [line, said === '' ? 'found unknown escape character' : said];
    }
    return [line, error.message.split('\n')[0] ?? error.message];
}
