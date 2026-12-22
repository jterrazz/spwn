import { wire } from '../schema/schema.ts';
import type { Wired } from '../schema/schema.ts';
import { fold, keys, twice } from './json.ts';
import type { Written } from './json.ts';

// value: how an input is typed: `argument` a positional word of the command, `argument-optional` one that may be
// left out, after every other argument, `words` the last of them, which takes every word left, joined by one space,
// or each kept as one word when it is held by a list, `flag` a `--name value`, `switch` a `--name` that holds no value,
// `true` when it is given, and `on` the machine the call acts on, typed `--on <machine>`, one at most.
export type How = 'argument' | 'argument-optional' | 'flag' | 'on' | 'switch' | 'words';

// value: what an input holds: a text, a text that may be absent (null when the flag is not given, or when the words
// held so are all left out), or a list of texts, a flag given as many times as there are values, each `--name value`
// adding one in the order typed.
type Held = 'list' | 'optional' | 'text';

// value: one input as a brick declares it, once: the value the command's options, the page's fields, the reference
// and the refusals are derived from. `short` is the one small letter a flag or a switch may be written by; `path` says
// the input may name a path of the Mac that answers the call, which a declaration then judges by its `here`, and which
// the command line makes absolute from the folder it is typed in before it sends it (E2E-FIX-A #1). `unsaid` keeps an
// input a call reads out of every help, reference and completion, for one no build can serve yet.
type Declared = {
    readonly help?: string;
    readonly held?: Held;
    readonly how: How;
    readonly path?: true;
    readonly short?: string;
    readonly unsaid?: true;
};

// value: the inputs of a call, in the order a command reads its arguments and a document lists them.
export type Inputs = Readonly<Record<string, Declared>>;

type ValueOf<D extends Declared> = D extends { readonly held: 'list' }
    ? null | readonly string[]
    : D extends { readonly held: 'optional' }
      ? null | string
      : string;

// value: the document a call reads, inferred from its declared inputs.
export type InputOf<I extends Inputs> = { readonly [K in keyof I]: ValueOf<I[K]> };

// value: one field of a call's input, as the command and the page read it.
export type Input = {
    readonly argument: boolean;
    readonly help: string;
    readonly many: boolean;
    readonly name: string;
    // value: the input is the machine the call acts on, typed as `--on <machine>` by every command that takes it and
    // left out for This Mac; only the core gives it.
    readonly on: boolean;
    readonly optional: boolean;
    readonly rest: boolean;
    readonly short: string;
    readonly switch: boolean;
    readonly unsaid?: true;
};

// value: the inputs a person is told of.
export function told(inputs: readonly Input[]): readonly Input[] {
    return inputs.filter((one) => one.unsaid !== true);
}

// value: the letters every command already takes for itself, the help, the answer yes and the quiet form, which no
// input may be written by.
const reserved = new Set(['h', 'q', 'y']);

const hows = new Set<string>(['argument', 'argument-optional', 'flag', 'on', 'switch', 'words']);

function heldRefusal(name: string, declared: Declared): string {
    const held: string = declared.held ?? 'text';
    const listed = held === 'list' && (declared.how === 'flag' || declared.how === 'words');
    const optional = held === 'optional' && (declared.how === 'flag' || declared.how === 'words');
    if (held === 'text' || listed || optional) {
        return '';
    }
    return `input ${name} is not a string, the one kind this core derives, nor a flag held by a pointer to one or a list of them`;
}

function letterRefusal(name: string, declared: Declared, before: readonly Input[]): string {
    const short = declared.short ?? '';
    if (short === '') {
        return '';
    }
    if (declared.how === 'on') {
        return `input ${name} is a second machine the call acts on, or is written by a letter`;
    }
    if (
        declared.how === 'argument' ||
        declared.how === 'argument-optional' ||
        declared.how === 'words'
    ) {
        return `input ${name} is written by a letter and is no flag`;
    }
    if (!/^[a-z]$/u.test(short)) {
        return `input ${name} is written by ${JSON.stringify(short)}, which is not one small letter`;
    }
    if (reserved.has(short)) {
        return `input ${name} is written by -${short}, which every command takes for itself`;
    }
    return before.some((one) => one.short === short)
        ? `input ${name} is written by -${short}, as another input of the call is`
        : '';
}

function placeRefusal(name: string, declared: Declared, before: readonly Input[]): string {
    const argument =
        declared.how === 'argument' ||
        declared.how === 'argument-optional' ||
        declared.how === 'words';
    if (!hows.has(declared.how)) {
        return `input ${name} is none of argument, words, flag, switch and on`;
    }
    if (declared.how === 'on' && before.some((one) => one.on)) {
        return `input ${name} is a second machine the call acts on, or is written by a letter`;
    }
    if (argument && before.some((one) => one.rest)) {
        return `input ${name} is an argument after the words, which take every word left`;
    }
    if (declared.how === 'argument' && before.some((one) => one.optional)) {
        return `input ${name} is an argument needed after one that may be left out`;
    }
    return '';
}

function nameRefusal(name: string): string {
    if (name === '') {
        return 'an input has no name';
    }
    return /^\d+$/u.test(name)
        ? `input ${name} is named by a number, which a document does not keep in its place`
        : '';
}

function inputOf(name: string, declared: Declared): Input {
    return {
        argument:
            declared.how === 'argument' ||
            declared.how === 'argument-optional' ||
            declared.how === 'words',
        help: declared.help ?? '',
        many: declared.held === 'list',
        name,
        on: declared.how === 'on',
        optional:
            declared.how === 'argument-optional' ||
            (declared.how === 'words' && declared.held === 'optional'),
        rest: declared.how === 'words',
        short: declared.short ?? '',
        switch: declared.how === 'switch',
        ...(declared.unsaid === true ? { unsaid: true } : {}),
    };
}

// invariant: a declaration that cannot be derived from is refused when the program is composed, never when a user
// runs the call: each refusal is a sentence, and none is the empty one.
export function inputsOf(inputs: Inputs): readonly [readonly Input[], string] {
    const derived: Input[] = [];
    for (const [name, declared] of Object.entries(inputs)) {
        const refusal =
            nameRefusal(name) ||
            placeRefusal(name, declared, derived) ||
            heldRefusal(name, declared) ||
            letterRefusal(name, declared, derived);
        if (refusal !== '') {
            return [derived, refusal];
        }
        derived.push(inputOf(name, declared));
    }
    return [derived, ''];
}

function heldOn(declared: Declared): Wired<unknown> | { readonly sometimes: Wired<unknown> } {
    switch (declared.held) {
        case 'list': {
            return wire.list(wire.text());
        }
        case 'optional': {
            return wire.sometimes(wire.text());
        }
        default: {
            return wire.text();
        }
    }
}

// invariant: the document a call reads is its inputs as the wire carries them, a document of no name: each input by
// its name, a text, a text that may be left out when it is held by a pointer, or a list of texts.
export function documentOf(inputs: Inputs): Wired<unknown> {
    return wire.document(
        '',
        Object.fromEntries(Object.entries(inputs).map(([name, one]) => [name, heldOn(one)])),
    );
}

function kindOf(value: unknown): string {
    if (Array.isArray(value)) {
        return 'an array';
    }
    if (typeof value === 'object') {
        return 'a document';
    }
    return `a ${typeof value === 'string' ? 'text' : typeof value === 'boolean' ? 'bool' : 'number'}`;
}

function heldValue(input: Input, value: unknown): unknown {
    if (input.many) {
        const listed =
            Array.isArray(value) && value.every((one) => one === null || typeof one === 'string');
        if (!listed) {
            throw new TypeError(
                `json: the input ${input.name} holds ${kindOf(value)}, not a list of texts`,
            );
        }
        return value.map((one: unknown) => (typeof one === 'string' ? one : ''));
    }
    if (typeof value !== 'string') {
        throw new TypeError(`json: the input ${input.name} holds ${kindOf(value)}, not text`);
    }
    return value;
}

function empty(inputs: readonly Input[], declared: Inputs): Record<string, unknown> {
    const document: Record<string, unknown> = {};
    for (const input of inputs) {
        const held = declared[input.name]?.held;
        document[input.name] = held === 'list' || held === 'optional' ? null : '';
    }
    return document;
}

// invariant: one input written twice in any case is refused before any value is read (WIRE-ONE-KEY): the oracle read
// the last key, and what a guard read of the input was not what the call acted on.
export function once(written: readonly Written[]): void {
    const again = twice(written);
    if (again !== undefined) {
        throw new TypeError(
            `json: the key ${JSON.stringify(again)} writes an input written before`,
        );
    }
}

// invariant: an input is the document the call reads or it is refused, as Go decodes it into the call's input with
// unknown fields disallowed: a key names an input in any case, a null leaves it as it was, and a value of another kind
// is refused, and so is one input written twice, by `once`. Every input the document does not give holds its empty
// value, in the order declared.
export function decode(
    inputs: readonly Input[],
    declared: Inputs,
    raw: string,
): Record<string, unknown> {
    const document = empty(inputs, declared);
    if (raw === '' || raw.trim() === 'null') {
        return document;
    }
    const written = keys(raw);
    if (written === undefined) {
        throw new TypeError(
            `json: the input is ${kindOf(JSON.parse(raw) as unknown)}, not a document`,
        );
    }
    once(written);
    for (const { key, raw: value } of written) {
        const input = inputs.find((one) => fold(one.name) === fold(key));
        if (input === undefined) {
            throw new TypeError(`json: unknown field ${JSON.stringify(key)}`);
        }
        const parsed: unknown = JSON.parse(value);
        if (parsed !== null) {
            // invariant: older callers sent path words as one space-separated text. A list already holds
            // the boundaries of each path, including any spaces inside it.
            const legacy = input.many && input.rest && declared[input.name]?.path === true;
            document[input.name] =
                legacy && typeof parsed === 'string'
                    ? parsed.split(/\s+/u).filter((word) => word !== '')
                    : heldValue(input, parsed);
        }
    }
    return document;
}

// value: why a call's name is not one, or nothing when it is.
export function callNameRefusal(name: string): string {
    const dot = name.indexOf('.');
    return dot <= 0 || dot === name.length - 1
        ? `${JSON.stringify(name)} is not named <brick>.<verb>`
        : '';
}
