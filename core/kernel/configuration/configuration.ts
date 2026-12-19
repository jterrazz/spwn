import { refused as refusedType } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import type { Variable } from './place.ts';

// value: the configuration is how the PROGRAM runs: where it finds what it needs, how much it says. It is read once,
// when the program starts, from the defaults its units declare, then one file, then the environment.
// invariant: it is not a setting, which is a state of the owner's machine, nor a key of a Machinefile, which is what
// a machine should be.

// value: the kind of a key's value, as the configuration words it.
export type Kind = 'number' | 'text' | 'yes-or-no';

// value: one key of a section: its name, the kind of its value, what it is when nothing says otherwise.
// invariant: a secret has no default, is never printed, and never leaves the program.
export type Key = {
    readonly default: string;
    readonly kind: string;
    readonly name: string;
    readonly secret: boolean;
    readonly summary: string;
};

// value: one key as a unit declares it, where Go reads a field's tags: its name, `json`; its kind; its `default`;
// the sentence that says it, `help`; and whether it is a `secret`.
export type Field = {
    readonly default?: string;
    readonly help?: string;
    readonly json: string;
    readonly kind: Kind;
    readonly secret?: boolean;
};

export type Fields = Readonly<Record<string, Field>>;

// value: the values of a section in the shape that declared it: a number, a yes or no, or a text, by its kind.
export type Shaped<F extends Fields> = {
    readonly [K in keyof F]: F[K]['kind'] extends 'number'
        ? number
        : F[K]['kind'] extends 'yes-or-no'
          ? boolean
          : string;
};

// value: the values of one section, checked against its declaration: what a unit is handed, and all it is handed.
export type Values = ReadonlyMap<string, string>;

// value: where values come from, above the defaults: the sections of one file, and the variables of the environment,
// a variable not set answering nothing.
export type Source = {
    readonly file?: ReadonlyMap<string, ReadonlyMap<string, string>>;
    readonly variable?: Variable;
};

export const refused = new Mode({
    code: 'configuration.refused',
    repair: 'run `configuration show` to read the keys, then correct the file or the variable',
    type: refusedType,
    when: 'the configuration of the program names a key nothing declares, or gives one a value of another kind',
});

const printable = /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u;

const escapes: Readonly<Record<string, string>> = {
    '\u0007': String.raw`\a`,
    '\b': String.raw`\b`,
    '\f': String.raw`\f`,
    '\n': String.raw`\n`,
    '\r': String.raw`\r`,
    '\t': String.raw`\t`,
    '\u000B': String.raw`\v`,
    '"': String.raw`\"`,
    '\\': String.raw`\\`,
};

// value: a text as Go's `%q` writes it: between double quotes, a quote and a backslash escaped, a control character
// by its escape or as `\x` and two hex digits, another character no one can see as `\u` and four, or `\U` and eight.
function quoted(text: string): string {
    let written = '';
    for (const character of text) {
        const code = character.codePointAt(0) ?? 0;
        const escape = Object.hasOwn(escapes, character) ? escapes[character] : undefined;
        if (escape !== undefined) {
            written += escape;
        } else if (printable.test(character)) {
            written += character;
        } else if (code < 0x20 || code === 0x7f) {
            written += `\\x${code.toString(16).padStart(2, '0')}`;
        } else if (code < 0x1_00_00) {
            written += `\\u${code.toString(16).padStart(4, '0')}`;
        } else {
            written += `\\U${code.toString(16).padStart(8, '0')}`;
        }
    }
    return `"${written}"`;
}

const int64 = { high: 2n ** 63n - 1n, low: -(2n ** 63n) };

// value: a number as Go's `strconv.Atoi` reads it on 64 bits: a sign, then decimal digits, within its range; none
// for another text, and the nearest end of the range for one past it.
function atoi(text: string): readonly [number, boolean] {
    if (!/^[+-]?[0-9]+$/u.test(text)) {
        return [0, false];
    }
    const value = BigInt(text);
    if (value > int64.high) {
        return [Number(int64.high), false];
    }
    if (value < int64.low) {
        return [Number(int64.low), false];
    }
    return [Number(value), true];
}

const yes = new Set(['1', 't', 'T', 'TRUE', 'true', 'True']);
const no = new Set(['0', 'f', 'F', 'FALSE', 'false', 'False']);

// value: a yes or no as Go's `strconv.ParseBool` reads it, and whether it is one.
function parseBool(text: string): readonly [boolean, boolean] {
    return [yes.has(text), yes.has(text) || no.has(text)];
}

// invariant: a number is one JavaScript holds whole, or refused: never rounded to the nearest it holds.
function accepts(key: Key, value: string): string | undefined {
    const [number, isNumber] = atoi(value);
    const fits =
        key.kind === 'number' ? isNumber : key.kind === 'yes-or-no' ? parseBool(value)[1] : true;
    if (!fits) {
        return `${quoted(value)} is not a ${key.kind}`;
    }
    return key.kind === 'number' && !Number.isSafeInteger(number)
        ? `${quoted(value)} is past the numbers the program holds whole, from ${String(-Number.MAX_SAFE_INTEGER)} to ${String(Number.MAX_SAFE_INTEGER)}`
        : undefined;
}

// value: the section of one unit: every key it reads, declared by the unit and by nobody else.
export class Section<F extends Fields = Fields> {
    readonly name: string;
    readonly summary: string;
    readonly keys: readonly Key[];
    readonly fields: F;

    constructor(name: string, summary: string, fields: F) {
        this.name = name;
        this.summary = summary;
        this.fields = fields;
        this.keys = Object.values(fields).map((field) => ({
            default: field.default ?? '',
            kind: field.kind,
            name: field.json,
            secret: field.secret ?? false,
            summary: field.help ?? '',
        }));
    }

    // invariant: a declaration is whole or refused: every key has a name, a kind the configuration knows and a
    // sentence, a default of its own kind, and a secret has no default.
    sound(): void {
        for (const key of this.keys) {
            if (
                key.name === '' ||
                !['number', 'text', 'yes-or-no'].includes(key.kind) ||
                key.summary === ''
            ) {
                throw new Error(
                    `the section ${this.name} has a key with no name, no sentence, or a kind that is not text, a number or yes-or-no`,
                );
            }
            if (key.secret && key.default !== '') {
                throw new Error(
                    `${this.name}.${key.name} is a secret, and a secret has no default`,
                );
            }
            if (key.default !== '' && accepts(key, key.default) !== undefined) {
                throw new Error(`${this.name}.${key.name} has a default that is not ${key.kind}`);
            }
        }
    }

    // value: the one variable of the environment that sets a key, the same rule for every unit.
    variable(key: string): string {
        return `spwn_${this.name}_${key}`.replaceAll('-', '_').toUpperCase();
    }

    // value: the values of a section as anything outside the program may see them: a secret says that it is set, never
    // what it is.
    shown(values: Values): Values {
        const shown = new Map<string, string>();
        for (const key of this.keys) {
            const value = values.get(key.name) ?? '';
            if (!key.secret) {
                shown.set(key.name, value);
            } else if (value !== '') {
                shown.set(key.name, '(set)');
            }
        }
        return shown;
    }
}

// value: a section declared by its shape, one field per key.
export function declare<const F extends Fields>(
    name: string,
    summary: string,
    fields: F,
): Section<F> {
    return new Section(name, summary, fields);
}

// invariant: every section and every key the file names is declared, or the file is refused.
function declaredAll(sections: readonly Section[], file: Source['file']): void {
    for (const [name, keys] of file ?? []) {
        const section = sections.find((one) => one.name === name);
        if (section === undefined) {
            throw refused.of(
                `the file has a section \`${name}\`, which no unit of this build declares`,
            );
        }
        const stranger = [...keys.keys()].find(
            (key) => !section.keys.some((one) => one.name === key),
        );
        if (stranger !== undefined) {
            throw refused.of(
                `the file sets \`${name}.${stranger}\`, a key its section does not declare`,
            );
        }
    }
}

// value: the value of one key, the last of its default, the file and the environment that sets it, with where it
// came from.
function valued(section: Section, key: Key, source: Source): readonly [string, string] {
    const variable = section.variable(key.name);
    const given = source.variable?.(variable);
    if (given !== undefined) {
        return [given, `the variable ${variable}`];
    }
    const written = source.file?.get(section.name)?.get(key.name);
    return written === undefined ? [key.default, 'its default'] : [written, 'the file'];
}

// invariant: the configuration is resolved once, whole or not at all: defaults, then the file, then the environment.
// A section or a key of the file that nothing declares is refused, and so is a value of another kind, in a sentence
// that names the key and where its value came from. An empty value is a number or a yes or no only as a key's own
// default, left empty: one the file or the environment sets empty is refused, never read as 0 or no.
export function resolve(sections: readonly Section[], source: Source): Map<string, Values> {
    declaredAll(sections, source.file);
    const resolved = new Map<string, Values>();
    for (const section of sections) {
        const values = new Map<string, string>();
        for (const key of section.keys) {
            const [value, from] = valued(section, key, source);
            const wrong = accepts(key, value);
            if (wrong !== undefined && (value !== '' || from !== 'its default')) {
                throw refused.of(`${section.name}.${key.name}, from ${from}: ${wrong}`);
            }
            values.set(key.name, value);
        }
        resolved.set(section.name, values);
    }
    return resolved;
}

function shapedAs<F extends Fields>(
    section: Section<F>,
    values: Readonly<Record<string, unknown>>,
): values is Shaped<F> {
    return Object.entries(section.fields).every(([field, declared]) => {
        const kind = { number: 'number', text: 'string', 'yes-or-no': 'boolean' }[declared.kind];
        return typeof values[field] === kind;
    });
}

// value: the values of a section in the shape that declared it.
export function read<F extends Fields>(section: Section<F>, values: Values): Shaped<F> {
    const shaped: Record<string, unknown> = Object.fromEntries(
        Object.entries(section.fields).map(([field, declared]) => {
            const value = values.get(declared.json) ?? '';
            const kinds = { number: atoi(value)[0], text: value, 'yes-or-no': parseBool(value)[0] };
            return [field, kinds[declared.kind]];
        }),
    );
    if (!shapedAs(section, shaped)) {
        throw new TypeError(`configuration: ${section.name} is not read in its shape`);
    }
    return shaped;
}
