import { nothing, number, text, yesNo } from './node.ts';
import type { Form } from './node.ts';

const longPrefix = 'tag:yaml.org,2002:';

// value: a tag as the oracle writes it short: `tag:yaml.org,2002:int` is `!!int`, any other tag is itself.
export function shortTag(tag: string): string {
    return tag.startsWith(longPrefix) ? `!!${tag.slice(longPrefix.length)}` : tag;
}

const listed = new Map<string, string>([
    ...['true', 'True', 'TRUE', 'false', 'False', 'FALSE'].map((one) => [one, '!!bool'] as const),
    ...['', '~', 'null', 'Null', 'NULL'].map((one) => [one, '!!null'] as const),
    ...[
        '.nan',
        '.NaN',
        '.NAN',
        '.inf',
        '.Inf',
        '.INF',
        '+.inf',
        '+.Inf',
        '+.INF',
        '-.inf',
        '-.Inf',
        '-.INF',
    ].map((one) => [one, '!!float'] as const),
    ['<<', '!!merge'],
]);

function hintOf(first: string | undefined): string {
    if (first === undefined) {
        return 'N';
    }
    if (first === '+' || first === '-') {
        return 'S';
    }
    if (first >= '0' && first <= '9') {
        return 'D';
    }
    if ('yYnNtTfFoO~'.includes(first)) {
        return 'M';
    }
    return first === '.' ? '.' : '';
}

const int64 = { high: 2n ** 63n - 1n, low: -(2n ** 63n) };
const uint64 = 2n ** 64n - 1n;

const digitsOf: Record<number, RegExp> = {
    2: /^[01]+$/u,
    8: /^[0-7]+$/u,
    10: /^[0-9]+$/u,
    16: /^[0-9a-fA-F]+$/u,
};

function parsedIn(digits: string, base: number): bigint | null {
    if (!(digitsOf[base]?.test(digits) ?? false)) {
        return null;
    }
    const prefix = { 2: '0b', 8: '0o', 10: '', 16: '0x' }[base] ?? '';
    return BigInt(prefix + digits);
}

const prefixBases: Record<string, number> = { '0b': 2, '0o': 8, '0x': 16 };

function baseOf(body: string): readonly [string, number] {
    const base = prefixBases[body.slice(0, 2).toLowerCase()];
    if (base !== undefined) {
        return [body.slice(2), base];
    }
    return body.length > 1 && body.startsWith('0') ? [body.slice(1), 8] : [body, 10];
}

// value: Go's `strconv.ParseInt(text, 0, 64)` and `ParseUint`: a sign for the first alone, then a `0x`, `0o` or `0b`
// prefix, a leading `0` for octal, or decimal digits, within 64 bits; null for any other text.
function goIntegerOf(written: string, signed: boolean): bigint | null {
    const sign = signed && (written.startsWith('-') || written.startsWith('+')) ? written[0] : '';
    const [digits, base] = baseOf(written.slice(sign?.length ?? 0));
    const magnitude = parsedIn(digits, base);
    if (magnitude === null) {
        return null;
    }
    const value = sign === '-' ? -magnitude : magnitude;
    const within = signed ? value >= int64.low && value <= int64.high : value <= uint64;
    return within ? value : null;
}

function goInteger(written: string, signed: boolean): boolean {
    return goIntegerOf(written, signed) !== null;
}

const yamlStyleFloat = /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?$/u;

// value: Go's `underscoreOK` for a number with no base prefix: an underscore only between two digits.
function underscored(written: string): boolean {
    let saw = '^';
    for (const character of written) {
        if (character >= '0' && character <= '9') {
            saw = '0';
        } else if (character === '_') {
            if (saw !== '0') {
                return false;
            }
            saw = '_';
        } else if (saw === '_') {
            return false;
        } else {
            saw = '!';
        }
    }
    return saw !== '_';
}

function goFloat(written: string): boolean {
    return Number.isFinite(Number(written));
}

// value: Go's `strconv.ParseInt(text, base, 64)` and `ParseUint` for a base that is given, as a yes or no: a sign
// for the first alone, then digits of the base, within 64 bits.
function basedOf(written: string, base: number, signed: boolean): bigint | null {
    const sign = signed && /^[-+]/u.test(written) ? written.slice(0, 1) : '';
    const magnitude = parsedIn(written.slice(sign.length), base);
    if (magnitude === null) {
        return null;
    }
    const value = sign === '-' ? -magnitude : magnitude;
    const within = signed ? value >= int64.low && value <= int64.high : value <= uint64;
    return within ? value : null;
}

// invariant: go-yaml reads what follows `0b` or `0o` as a number of that base with its own sign (`0b-1` is a
// number), and what follows `-0b` or `-0o` as its digits alone.
function prefixedOf(plain: string, prefix: string, base: number): bigint | null {
    if (plain.startsWith(prefix)) {
        const rest = plain.slice(prefix.length);
        return basedOf(rest, base, true) ?? basedOf(rest, base, false);
    }
    return plain.startsWith(`-${prefix}`)
        ? basedOf(`-${plain.slice(prefix.length + 1)}`, base, true)
        : null;
}

function prefixed(plain: string, prefix: string, base: number): boolean {
    return prefixedOf(plain, prefix, base) !== null;
}

// value: a decimal integer of few enough digits that it is within 64 bits.
const short = /^[1-9][0-9]{0,17}$/u;

function numbered(written: string): string {
    if (short.test(written)) {
        return '!!int';
    }
    const plain = written.replaceAll('_', '');
    if (goInteger(plain, true) || goInteger(plain, false)) {
        return '!!int';
    }
    if (yamlStyleFloat.test(plain) && goFloat(plain)) {
        return '!!float';
    }
    return prefixed(plain, '0b', 2) || prefixed(plain, '0o', 8) ? '!!int' : '!!str';
}

// value: the tag a plain scalar resolves to, as go-yaml v3's `resolve` answers it for an untagged value: the words of
// its table, then a number by Go's own parsers. A timestamp resolves to `!!timestamp`, which is read as text anyway,
// so it is answered `!!str` here.
export function resolve(written: string): string {
    const hint = hintOf(written[0]);
    if (hint === '') {
        return '!!str';
    }
    const word = listed.get(written);
    if (word !== undefined && word !== '!!merge') {
        return word;
    }
    if (hint === '.') {
        const plain = written.replaceAll('_', '');
        const decimal = /^\.[0-9]+(?:[eE][-+]?[0-9]+)?$/u.test(plain);
        return decimal && underscored(written) && goFloat(plain) ? '!!float' : '!!str';
    }
    return hint === 'D' || hint === 'S' ? numbered(written) : '!!str';
}

const floats: ReadonlyMap<string, number> = new Map(
    [...listed]
        .filter(([, tag]) => tag === '!!float')
        .map(([word]) => {
            const lowered = word.toLowerCase();
            return [
                word,
                lowered.endsWith('nan')
                    ? Number.NaN
                    : lowered.startsWith('-')
                      ? -Infinity
                      : Infinity,
            ] as const;
        }),
);

// value: the number a scalar resolved to a number holds, as go-yaml decodes it into an empty interface: a word of its
// table, an integer of 64 bits, signed before unsigned, a float by Go's parser, then what follows `0b` or `0o`; null
// for a text that is none. An integer is held whole, as Go holds it, and never rounded to a float.
export function numberOf(written: string): bigint | null | number {
    const word = floats.get(written);
    if (word !== undefined) {
        return word;
    }
    const plain = written.replaceAll('_', '');
    const integer = goIntegerOf(plain, true) ?? goIntegerOf(plain, false);
    if (integer !== null) {
        return integer;
    }
    if (yamlStyleFloat.test(plain) && goFloat(plain)) {
        return Number(plain);
    }
    return prefixedOf(plain, '0b', 2) ?? prefixedOf(plain, '0o', 8);
}

// value: what a tag makes of a place of a document: a map or a list by its kind, a scalar by its short tag.
export function formOf(tag: string): Form {
    switch (tag) {
        case '!!null': {
            return nothing;
        }
        case '!!int':
        case '!!float': {
            return number;
        }
        case '!!bool': {
            return yesNo;
        }
        default: {
            return text;
        }
    }
}
