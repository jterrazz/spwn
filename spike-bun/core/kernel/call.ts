import { NameNeeded, Needed, WordNeeded } from './confirmation.js';
import type { Asked } from './confirmation.js';
import { because, Failure, of } from './failure.js';
import type { Mode } from './failure.js';

// value: one field of a call's input: an argument is a positional word of the command, `rest` the last of them,
// which takes every word left, a `switch` a `--name` that holds no value, `on` the machine the call acts on, and any
// other a `--name value`.
export type Input = {
    readonly argument?: boolean;
    readonly help: string;
    readonly many?: boolean;
    readonly name: string;
    readonly on?: boolean;
    readonly optional?: boolean;
    readonly rest?: boolean;
    readonly short?: string;
    readonly switch?: boolean;
};

export type Document = Readonly<Record<string, readonly string[] | string>>;

// value: one call, stated once in its brick's contract. The command, its help and the brick's skill are derived from
// it; nothing else restates a line.
export type Declaration<Out> = {
    readonly acts?: boolean;
    readonly confirm?: (input: Document) => string;
    readonly erases?: string;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far?: boolean;
    readonly inputs: readonly Input[];
    readonly name: string;
    readonly names?: string;
    readonly summary: string;
    readonly when?: string;
    readonly word?: string;
    readonly answers?: Out;
};

export type Meta = {
    readonly acts: boolean;
    readonly confirms: boolean;
    readonly erases: string;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far: boolean;
    readonly inputs: readonly Input[];
    readonly name: string;
    readonly names: string;
    readonly plans: boolean;
    readonly summary: string;
    readonly when: string;
    readonly word: string;
};

export type Plan = { readonly steps: readonly string[]; readonly writes: readonly string[] };

export type Handler = {
    invoke: (asked: Asked, raw: string) => Promise<unknown>;
    readonly meta: Meta;
};

export const BadInput: Mode = {
    code: 'call.bad-input',
    repair: "send only the inputs the call's help lists",
    type: 'refused',
    when: 'the input is not the document the call reads',
};

export const Undeclared: Mode = {
    code: 'call.undeclared-failure',
    repair: 'report it: the brick owes this failure a declared code and a repair',
    type: 'failed',
    when: 'the call failed in a way its declaration does not list',
};

export const Unknown: Mode = {
    code: 'call.unknown',
    repair: "list the brick that owns the call in the program's composition",
    type: 'not-found',
    when: 'the program lists no brick that answers this call',
};

export function brickOf(meta: Meta): string {
    return meta.name.slice(0, meta.name.indexOf('.'));
}

export function verbOf(meta: Meta): string {
    return meta.name.slice(meta.name.indexOf('.') + 1);
}

// value: a document as the wire writes it, one line: the letters a page could read as markup written by their
// number, as the engine of this tree has always written them.
const marked = new RegExp(`[<>&${String.fromCodePoint(0x20_28, 0x20_29)}]`, 'gu');

export function written(value: unknown): string {
    return JSON.stringify(value).replaceAll(
        marked,
        (letter) => `\\u${letter.codePointAt(0)?.toString(16).padStart(4, '0') ?? ''}`,
    );
}

const blank = new Set([' ', '\t', '\n', '\r']);

function past(raw: string, from: number): number {
    let at = from;
    while (at < raw.length && blank.has(raw.charAt(at))) {
        at += 1;
    }
    return at;
}

function word(raw: string, from: number): number {
    let at = from + 1;
    while (at < raw.length && raw.charAt(at) !== '"') {
        at += raw.charAt(at) === '\\' ? 2 : 1;
    }
    return at + 1;
}

function value(raw: string, from: number): number {
    let at = from;
    let depth = 0;
    while (at < raw.length) {
        const letter = raw.charAt(at);
        if (letter === '"') {
            at = word(raw, at);
            if (depth === 0) {
                return at;
            }
            continue;
        }
        if (letter === '{' || letter === '[') {
            depth += 1;
        } else if (letter === '}' || letter === ']') {
            if (depth === 0) {
                return at;
            }
            depth -= 1;
            if (depth === 0) {
                return at + 1;
            }
        } else if (depth === 0 && (letter === ',' || blank.has(letter))) {
            return at;
        }
        at += 1;
    }
    return at;
}

export type Written = { readonly key: string; readonly raw: string };

// invariant: the keys of a document are read as they are written, in their order, a key written twice read twice:
// what a guard reads of an input and what the call acts on are one value, however the keys are written.
export function keys(raw: string): undefined | Written[] {
    try {
        if (typeof JSON.parse(raw) !== 'object') {
            return undefined;
        }
    } catch {
        return undefined;
    }
    let at = past(raw, 0);
    if (raw.charAt(at) !== '{') {
        return undefined;
    }
    const read: Written[] = [];
    at = past(raw, at + 1);
    while (at < raw.length && raw.charAt(at) === '"') {
        const end = word(raw, at);
        const key: unknown = JSON.parse(raw.slice(at, end));
        at = past(raw, past(raw, end) + 1);
        const closed = value(raw, at);
        read.push({ key: typeof key === 'string' ? key : '', raw: raw.slice(at, closed) });
        at = past(raw, closed);
        if (raw.charAt(at) === ',') {
            at = past(raw, at + 1);
        }
    }
    return read;
}

// value: every value a document gives the input named, in the order written, each key that is its name in any case
// counted: more than one is the input given twice.
export function held(raw: string, name: string): string[] {
    return (keys(raw) ?? [])
        .filter((one) => one.key.toLowerCase() === name.toLowerCase())
        .map((one) => one.raw);
}

// invariant: one input of a document is read as a call decodes the document into its input: the last key that is the
// input's name in any case fills it, and a null leaves it as it was.
export function field(raw: string, name: string): string {
    let read = '';
    for (const one of held(raw, name)) {
        if (one !== 'null') {
            const parsed: unknown = JSON.parse(one);
            read = typeof parsed === 'string' ? parsed : '';
        }
    }
    return read;
}

export function worded(meta: Meta, raw: string): boolean {
    return meta.word !== '' && (meta.when === '' || field(raw, meta.when) === meta.word);
}

function strings(parsed: unknown): parsed is string[] {
    return Array.isArray(parsed) && parsed.every((one) => typeof one === 'string');
}

// invariant: an input is the document the call reads or it is refused: a key that names no input of the call, in any
// case, or a value that is not text, is no input.
function decode(meta: Meta, raw: string): Document {
    const read: Record<string, readonly string[] | string> = {};
    if (raw === '') {
        return read;
    }
    const pairs = keys(raw);
    if (pairs === undefined) {
        throw because(BadInput, meta.name, new Error('json: the input is no document'));
    }
    for (const pair of pairs) {
        const input = meta.inputs.find((one) => one.name.toLowerCase() === pair.key.toLowerCase());
        if (input === undefined) {
            throw because(BadInput, meta.name, new Error(`json: unknown field "${pair.key}"`));
        }
        const parsed: unknown = JSON.parse(pair.raw);
        if (parsed === null) {
            continue;
        }
        if (typeof parsed === 'string' && input.many !== true) {
            read[input.name] = parsed;
        } else if (strings(parsed) && input.many === true) {
            read[input.name] = parsed;
        } else {
            throw because(
                BadInput,
                meta.name,
                new Error(`json: the input ${input.name} is no text`),
            );
        }
    }
    return read;
}

export function text(input: Document, name: string): string {
    const read = input[name];
    return typeof read === 'string' ? read : '';
}

function metaOf<Out>(declared: Declaration<Out>, plans: boolean): Meta {
    const [brick, verb] = declared.name.split('.');
    if (brick === undefined || brick === '' || verb === undefined || verb === '') {
        throw new Error(`call: "${declared.name}" is not named <brick>.<verb>`);
    }
    const names = declared.names ?? '';
    if (
        names !== '' &&
        (declared.confirm === undefined ||
            !declared.inputs.some(
                (one) => one.name === names && one.argument === true && one.optional !== true,
            ))
    ) {
        throw new Error(
            `call: ${declared.name} is confirmed by "${names}", which is no argument it needs`,
        );
    }
    const said = declared.word ?? '';
    if (said !== '' && (declared.confirm === undefined || names !== '' || /[ =]|^-/u.test(said))) {
        throw new Error(
            `call: ${declared.name} is confirmed by the word "${said}", which is no word one types`,
        );
    }
    return {
        acts: declared.acts ?? false,
        confirms: declared.confirm !== undefined,
        erases: declared.erases ?? '',
        errors: declared.errors,
        example: declared.example,
        far: declared.far ?? false,
        inputs: declared.inputs,
        name: declared.name,
        names,
        plans,
        summary: declared.summary,
        when: declared.when ?? '',
        word: said,
    };
}

// invariant: a declaration that cannot be derived from is refused when the program is composed, never when a user
// runs the call. A call that states what it destroys runs only once the word is given: the word its declaration
// names, the name of what it destroys, or the yes, and a yes alone never gives either of the first two. A call fails
// only by a mode its declaration lists.
export function bind<Out>(
    declared: Declaration<Out>,
    run: (asked: Asked, input: Document) => Out | Promise<Out>,
    plan?: (asked: Asked, input: Document) => Plan | Promise<Plan>,
): Handler {
    const meta = metaOf(declared, plan !== undefined);
    const listed = (raised: unknown): Failure => {
        if (
            raised instanceof Failure &&
            meta.errors.some((mode) => mode.code === raised.mode.code)
        ) {
            return raised;
        }
        return because(Undeclared, meta.name, raised);
    };
    return {
        invoke: async (asked: Asked, raw: string): Promise<unknown> => {
            const input = decode(meta, raw);
            if (asked.planning) {
                if (plan === undefined) {
                    throw of(BadInput, `${meta.name}: it has no plan`);
                }
                try {
                    return await plan(asked, input);
                } catch (error) {
                    throw listed(error);
                }
            }
            const asksWord = worded(meta, raw);
            const erases = meta.erases !== '' && field(raw, meta.erases) === 'true';
            if (declared.confirm !== undefined && !(meta.when !== '' && !asksWord)) {
                if (asksWord && asked.named === undefined) {
                    throw of(WordNeeded, `${meta.word}: ${declared.confirm(input)}`);
                }
                if ((meta.names !== '' || erases) && asked.named === undefined) {
                    throw of(NameNeeded, declared.confirm(input));
                }
                if (!asked.given) {
                    throw of(Needed, declared.confirm(input));
                }
            }
            try {
                return await run(asked, input);
            } catch (error) {
                throw listed(error);
            }
        },
        meta,
    };
}
