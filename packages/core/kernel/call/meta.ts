import type { Context } from '../confirmation/context.ts';
import { failed, notFound, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import type { Wired } from '../schema/schema.ts';
import type { Fresh } from './declaration.ts';
import { callNameRefusal, documentOf, inputsOf, once } from './inputs.ts';
import type { Input, Inputs } from './inputs.ts';
import { fold, keys } from './json.ts';
import type { Undone } from './undone.ts';

export type { Marked, Plan } from './plan.ts';

export type Meta = {
    readonly acts: boolean;
    // value: the documents the call reads and answers, as the wire carries them, for the generators and two builds.
    readonly answers: Wired<unknown>;
    readonly confirmationHelp?: string;
    readonly confirms: boolean;
    readonly shows?: () => boolean;
    // value: the inputs as the declaration states them, which the decode of the call's input reads.
    readonly declared: Inputs;
    readonly erases: string;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far: boolean;
    readonly follows: boolean;
    // value: the options no longer read, each with the sentence that says what is typed now (declaration.ts, `Acts`).
    readonly former?: Readonly<Record<string, string>>;
    // value: how long its last answer is worth showing (declaration.ts, `Fresh`); absent for a call nothing keeps.
    readonly fresh?: Fresh;
    readonly halts?: ((raw: string) => boolean) | true | undefined;
    // value: whether the input, as it is sent, names a path of the Mac that answers; an input that does not read as the
    // call's document is said to. Undefined for a call that never names one.
    readonly here: ((raw: string) => boolean) | undefined;
    readonly inputs: readonly Input[];
    // value: the call holds the word to the plan it runs itself (declaration.ts, `Plans`); absent for every other.
    readonly judges?: true;
    // value: the input that holds an id whose thing a person knows by a name (declaration.ts, `Worded`).
    readonly knows?: string | undefined;
    // value: `operation` for an act that lasts (declaration.ts, `Lasting`); absent for every other call.
    readonly lasts?: 'operation';
    readonly name: string;
    readonly names: string;
    readonly plans: boolean;
    readonly reads: Wired<unknown>;
    // value: the call names a secret in its line of the journal (declaration.ts, `Stated`); absent for every other.
    readonly secret?: true;
    readonly summary: string;
    // value: the machines an answer did not do (declaration.ts, `Stated`).
    readonly undone?: Undone;
    readonly watch: boolean;
    readonly when: string;
    readonly word: string;
    readonly yesFor?: readonly string[];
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

// invariant: as a call decodes it, the last key that is the input's name in any case fills it, and a null does not.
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

// value: a declaration as composition reads it, whatever its mark: whether it says what it destroys, and whether it
// judges a path of the Mac that answers.
export type Shape = Pick<Meta, 'fresh' | 'judges' | 'secret' | 'undone' | 'yesFor'> & {
    readonly answers: Wired<unknown>;
    readonly confirms: boolean;
    readonly erases?: string;
    readonly errors: readonly Mode[];
    readonly example: string;
    readonly far?: boolean;
    readonly here: boolean;
    readonly inputs: Inputs;
    readonly knows?: string;
    readonly lasts?: 'operation' | undefined;
    readonly mark?: string;
    readonly name: string;
    readonly names?: string;
    readonly summary: string;
    readonly when?: string;
    readonly word?: string;
};

function argumentTaken(inputs: readonly Input[], name: string): boolean {
    return inputs.some((one) => one.name === name && one.argument);
}

function flagTaken(inputs: readonly Input[], name: string): boolean {
    return inputs.some((one) => one.name === name && !one.argument && !one.switch && !one.on);
}

// invariant: a call confirmed by a name names an argument it takes; one it may leave out is confirmed, when it is left
// out, by the name of the machine the call acts on (`confirmedBy`).
function namesRefusal(d: Shape, inputs: readonly Input[]): string {
    const names = d.names ?? '';
    if (names !== '' && (!d.confirms || !argumentTaken(inputs, names))) {
        return `is confirmed by ${JSON.stringify(names)}, which is no argument it takes, or it destroys nothing`;
    }
    return '';
}

function erasesRefusal(d: Shape, inputs: readonly Input[]): string {
    const erases = d.erases ?? '';
    const taken = inputs.some((one) => one.name === erases && one.switch);
    if (erases !== '' && (!d.confirms || (d.names ?? '') !== '' || !taken)) {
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

function conditionalRefusal(d: Shape): string {
    if (d.yesFor === undefined) {
        return '';
    }
    const inputs = Object.values(d.inputs);
    const single = inputs.length === 1 && inputs[0]?.how === 'argument';
    const another = [d.names, d.word, d.when, d.erases].some((one) => (one ?? '') !== '');
    const choices = d.yesFor.length > 0 && d.yesFor.every((one) => one.trim() !== '');
    return d.mark === 'confirm' && d.confirms && !another && single && choices
        ? ''
        : 'a conditional yes needs choices for a single required argument and no other word';
}

// invariant: a call that asks a word asks it one way, and only of what it takes: a name of an argument it takes, a word
// one types alone, the switch it takes, a flag that holds the word. A call that destroys nothing asks none.
export function wordRefusal(d: Shape, inputs: readonly Input[]): string {
    return (
        conditionalRefusal(d) ||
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

type Said = Pick<Meta, 'fresh' | 'judges' | 'lasts' | 'secret' | 'undone' | 'yesFor'>;

function said({ fresh, judges, lasts, secret, undone, yesFor }: Shape): Said {
    return {
        ...(fresh === undefined ? {} : { fresh }),
        ...(judges === undefined ? {} : { judges }),
        ...(yesFor === undefined ? {} : { yesFor }),
        ...(lasts === undefined ? {} : { lasts }),
        ...(secret === undefined ? {} : { secret }),
        ...(undone === undefined ? {} : { undone }),
    };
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
        underived || callNameRefusal(d.name) || wordRefusal(d, inputs) || markRefusal(d, how.plans);
    if (refusal !== '') {
        throw new Error(`call: ${d.name}: ${refusal}`);
    }
    return {
        acts: d.mark === 'acts',
        answers: d.answers,
        confirms: d.confirms,
        declared: d.inputs,
        erases: d.erases ?? '',
        errors: d.errors,
        example: d.example,
        far: d.far ?? false,
        follows: false,
        here: how.here,
        inputs,
        knows: d.knows,
        name: d.name,
        names: d.names ?? '',
        plans: how.plans,
        reads: documentOf(d.inputs),
        summary: d.summary,
        watch: how.watch,
        when: d.when ?? '',
        word: d.word ?? '',
        ...said(d),
    };
}
