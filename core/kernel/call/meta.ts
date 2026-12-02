import { value, withValue } from '../confirmation/context.ts';
import type { Context } from '../confirmation/context.ts';
import { failed, held as heldFailure, notFound, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { inputsOf, once } from './inputs.ts';
import type { Input, Inputs } from './inputs.ts';
import { fold, keys } from './json.ts';

// value: what a call that changes something would do, said before anything changes: its steps in their order, and
// the files it would write.
export type Plan = { readonly steps: readonly string[]; readonly writes: readonly string[] };

export type Meta = {
    readonly acts: boolean;
    readonly confirms: boolean;
    readonly erases: string;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far: boolean;
    readonly follows: boolean;
    // value: whether the input, as it is sent, names a path of the Mac that answers; an input that does not read as the
    // call's document is said to. Undefined for a call that never names one.
    readonly here: ((raw: string) => boolean) | undefined;
    readonly inputs: readonly Input[];
    readonly name: string;
    readonly names: string;
    readonly plans: boolean;
    // value: the declared inputs the call reads, for what is generated from them.
    readonly reads: Inputs;
    readonly summary: string;
    readonly watch: boolean;
    readonly when: string;
    readonly word: string;
};

// invariant: a call answers once, by its promise; a watch answers through each, as many times as its document changes,
// and settles with nothing when its source ends or its context is done. A failure is thrown.
export type Handler = {
    invoke: (context: Context, raw: string, each?: (document: unknown) => void) => Promise<unknown>;
    meta: () => Meta;
};

export const badInput = new Mode({
    code: 'call.bad-input',
    repair: "send only the inputs the call's help lists",
    type: refused,
    when: 'the input is not the document the call reads',
});

export const undeclared = new Mode({
    code: 'call.undeclared-failure',
    repair: 'report it: the brick owes this failure a declared code and a repair',
    type: failed,
    when: 'the call failed in a way its declaration does not list',
});

export const unknown = new Mode({
    code: 'call.unknown',
    repair: "list the brick that owns the call in the program's composition",
    type: notFound,
    when: 'the program lists no brick that answers this call',
});

const planningKey = Symbol('call.planning');

// value: a context in which a call answers its plan and changes nothing.
export function planning(context: Context): Context {
    return withValue(context, planningKey, true);
}

// value: the context a plan reads what is in: the calls it asks answer as they are, never their plan.
export function reading(context: Context): Context {
    return withValue(context, planningKey, false);
}

export function isPlanning(context: Context): boolean {
    return value(context, planningKey) === true;
}

export function brick(meta: Meta): string {
    return meta.name.slice(0, Math.max(0, meta.name.indexOf('.')));
}

export function verb(meta: Meta): string {
    return meta.name.slice(meta.name.indexOf('.') + 1);
}

// value: every value a document gives the input named, in any case, in the order written.
export function held(raw: string, name: string): readonly string[] {
    return (keys(raw) ?? []).filter((one) => fold(one.key) === fold(name)).map((one) => one.raw);
}

// invariant: the one place an input that writes one name twice in any case is refused, as bad input, before anything
// reads it: the decode of every call, and the line the engine serves before its target and its word are read.
export function writtenOnce(name: string, raw: string): void {
    try {
        once(keys(raw) ?? []);
    } catch (error) {
        throw badInput.because(name, error);
    }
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

// value: the call asks its word for this input: always, or when the input it is asked by holds the word.
export function worded(meta: Meta, raw: string): boolean {
    return meta.word !== '' && (meta.when === '' || field(raw, meta.when) === meta.word);
}

// value: the platform's error on I/O: a DOM exception (an abort), or one that names what failed by a text code.
function platformError(thrown: Error): boolean {
    if (thrown instanceof DOMException || !('code' in thrown)) {
        return thrown instanceof DOMException;
    }
    const { code } = thrown;
    return typeof code === 'string';
}

// invariant: a panic is what no code threw on purpose: anything that is no error, or JavaScript's own error for a slip
// of the code, outside any declared failure's chain and not the platform's; an error the platform throws on I/O is a
// failure the call owes a declaration, never Spwn broken.
export function isPanic(thrown: unknown): boolean {
    if (!(thrown instanceof Error)) {
        return true;
    }
    if (heldFailure(thrown) !== undefined || platformError(thrown)) {
        return false;
    }
    return (
        thrown instanceof TypeError ||
        thrown instanceof RangeError ||
        thrown instanceof ReferenceError ||
        thrown instanceof SyntaxError ||
        thrown instanceof EvalError ||
        thrown instanceof URIError
    );
}

// value: a declaration as composition reads it, whatever its mark: whether it says what it destroys, and whether it
// judges a path of the Mac that answers.
export type Shape = {
    readonly confirms: boolean;
    readonly erases?: string;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far?: boolean;
    readonly here: boolean;
    readonly inputs: Inputs;
    readonly mark?: string;
    readonly name: string;
    readonly names?: string;
    readonly summary: string;
    readonly when?: string;
    readonly word?: string;
};

function argumentNeeded(inputs: readonly Input[], name: string): boolean {
    return inputs.some((one) => one.name === name && one.argument && !one.optional);
}

function switchTaken(inputs: readonly Input[], name: string): boolean {
    return inputs.some((one) => one.name === name && one.switch);
}

function flagTaken(inputs: readonly Input[], name: string): boolean {
    return inputs.some((one) => one.name === name && !one.argument && !one.switch && !one.on);
}

function namesRefusal(d: Shape, inputs: readonly Input[]): string {
    const names = d.names ?? '';
    if (names !== '' && (!d.confirms || !argumentNeeded(inputs, names))) {
        return `is confirmed by ${JSON.stringify(names)}, which is no argument it needs, or it destroys nothing`;
    }
    return '';
}

function erasesRefusal(d: Shape, inputs: readonly Input[]): string {
    const erases = d.erases ?? '';
    if (erases !== '' && (!d.confirms || (d.names ?? '') !== '' || !switchTaken(inputs, erases))) {
        return `erases by ${JSON.stringify(erases)}, which is no switch it takes, or it is confirmed by no word, or by a name already`;
    }
    return '';
}

function typedWordRefusal(d: Shape): string {
    const word = d.word ?? '';
    const another = (d.names ?? '') !== '' || (d.erases ?? '') !== '';
    if (word !== '' && (!d.confirms || another || /[ =]/u.test(word) || word.startsWith('-'))) {
        return `is confirmed by the word ${JSON.stringify(word)}, which is no word one types, or it destroys nothing, or it is confirmed by a name already`;
    }
    return '';
}

function whenRefusal(d: Shape, inputs: readonly Input[]): string {
    const when = d.when ?? '';
    if (when !== '' && ((d.word ?? '') === '' || !flagTaken(inputs, when))) {
        return `asks its word when ${JSON.stringify(when)} holds it, which is no flag it takes, or it declares no word`;
    }
    return '';
}

// invariant: a call that asks a word asks it one way, and only of what it takes: a name of an argument it needs, a word
// one types alone, the switch it takes, a flag that holds the word. A call that destroys nothing asks none.
export function wordRefusal(d: Shape, inputs: readonly Input[]): string {
    return (
        namesRefusal(d, inputs) ||
        erasesRefusal(d, inputs) ||
        typedWordRefusal(d) ||
        whenRefusal(d, inputs)
    );
}

function keptMark(d: Shape): boolean {
    const asks =
        d.confirms || [d.names, d.word, d.when, d.erases].some((one) => (one ?? '') !== '');
    switch (d.mark) {
        case 'confirm': {
            return d.confirms;
        }
        case 'reads':
        case 'acts': {
            return !asks;
        }
        default: {
            return d.mark === 'plans';
        }
    }
}

// invariant: the mark a declaration carries is the one it keeps, read again at composition for a caller the compiler
// did not see: a mark there is, `confirm` with what it destroys, `reads` and `acts` with no word, `plans` with its
// plan, and `here` beside every input that may be a path of the Mac that answers.
export function markRefusal(d: Shape, plans: boolean): string {
    const paths = Object.values(d.inputs).some((one) => one.path === true);
    if (!keptMark(d)) {
        return `is marked ${JSON.stringify(d.mark ?? '')}, which says nothing it keeps`;
    }
    if ((d.mark === 'plans') !== plans) {
        return plans
            ? 'is bound with a plan, and is not marked plans'
            : 'is marked plans, and is bound with no plan';
    }
    return paths && !d.here ? 'takes a path of the Mac that answers, and says no `here`' : '';
}

function nameRefusal(name: string): string {
    const dot = name.indexOf('.');
    return dot <= 0 || dot === name.length - 1
        ? `${JSON.stringify(name)} is not named <brick>.<verb>`
        : '';
}

// invariant: a declaration that cannot be derived from is refused when the program is composed, never when a user
// runs the call.
export function metaOf(
    d: Shape,
    how: {
        readonly here: ((raw: string) => boolean) | undefined;
        readonly plans: boolean;
        readonly watch: boolean;
    },
): Meta {
    const [inputs, underived] = inputsOf(d.inputs);
    const refusal =
        underived || nameRefusal(d.name) || wordRefusal(d, inputs) || markRefusal(d, how.plans);
    if (refusal !== '') {
        throw new Error(`call: ${d.name}: ${refusal}`);
    }
    return {
        acts: d.mark === 'acts',
        confirms: d.confirms,
        erases: d.erases ?? '',
        errors: d.errors,
        example: d.example,
        far: d.far ?? false,
        follows: false,
        here: how.here,
        inputs,
        name: d.name,
        names: d.names ?? '',
        plans: how.plans,
        reads: d.inputs,
        summary: d.summary,
        watch: how.watch,
        when: d.when ?? '',
        word: d.word ?? '',
    };
}
