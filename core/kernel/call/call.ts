import * as confirmation from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import * as failure from '../failure/failure.ts';
import { decode } from './inputs.ts';
import type { InputOf, Inputs } from './inputs.ts';
import { marshal } from './json.ts';
import { badInput, field, isPanic, isPlanning, metaOf, undeclared, unknown, worded } from './meta.ts';
import type { Handler, Meta, Plan, Shape } from './meta.ts';

export type { Declared, Held, How, Input, InputOf, Inputs } from './inputs.ts';
export type { Handler, Meta, Plan } from './meta.ts';
export {
    badInput,
    brick,
    field,
    held,
    isPanic,
    isPlanning,
    planning,
    reading,
    undeclared,
    unknown,
    verb,
    worded,
} from './meta.ts';

type PathOf<I extends Inputs> = { [K in keyof I]: I[K] extends { readonly path: true } ? true : never }[keyof I];

// value: an input that may name a path of the Mac that answers makes `here` part of the declaration's type (L21-HOLD):
// a far call asked with such an input is refused to every far device before its handler runs, whatever it was paired
// for and whatever word it gives, since a path of a Mac is reached from that Mac alone.
type Here<I extends Inputs> = [PathOf<I>] extends [never]
    ? { readonly here?: (input: InputOf<I>) => boolean }
    : { readonly here: (input: InputOf<I>) => boolean };

// value: what every call states once in its brick's contract, from which the command, its help and the brick's skill
// are derived: `name` is `<brick>.<verb>`, `example` the words after the program's name, and a call `far` a paired Mac
// may ask; one not marked is answered at this Mac alone. `answers` is never written: it carries the document's type.
type Stated<I extends Inputs, Out> = Here<I> & {
    readonly answers?: Out;
    readonly errors: readonly failure.Mode[];
    readonly example: string;
    readonly far?: boolean;
    readonly inputs: I;
    readonly name: string;
    readonly summary: string;
};

// value: how a call that destroys asks its word: `names` the argument typed again after `--confirm`, `word` the word
// typed after it for a call that destroys what no argument names, `when` the input that makes the call ask its word
// only when that input holds the word, and `erases` the switch that, given, makes the word the name of the machine the
// call acts on, typed again after `--confirm`, and refuses `--yes`.
type Worded = {
    readonly erases?: string;
    readonly names?: string;
    readonly when?: string;
    readonly word?: string;
};

type NoWord = {
    readonly confirm?: never;
    readonly erases?: never;
    readonly names?: never;
    readonly when?: never;
    readonly word?: never;
};

type Destroys<I extends Inputs> = (input: InputOf<I>) => confirmation.Action;

// invariant: a declaration says what it does to a machine by its mark, and the mark is part of its type (ACTS-MARKED):
// `reads` changes nothing; `confirm` destroys what `confirm` says and runs only once the word is given; `plans`
// answers its plan instead in a context that plans, and is bound with that plan; `acts` changes the machine it is
// asked on though it asks no word and answers no plan. A declaration with no mark does not compile.
export type Reads<I extends Inputs, Out> = NoWord & Stated<I, Out> & { readonly mark: 'reads' };
export type Confirms<I extends Inputs, Out> = Stated<I, Out> &
    Worded & { readonly confirm: Destroys<I>; readonly mark: 'confirm' };
export type Plans<I extends Inputs, Out> = Stated<I, Out> &
    Worded & { readonly confirm?: Destroys<I>; readonly mark: 'plans' };
export type Acts<I extends Inputs, Out> = NoWord & Stated<I, Out> & { readonly mark: 'acts' };

export type Declaration<I extends Inputs, Out> = Acts<I, Out> | Confirms<I, Out> | Plans<I, Out> | Reads<I, Out>;

type Unplanned<I extends Inputs, Out> = Acts<I, Out> | Confirms<I, Out> | Reads<I, Out>;

type Run = (context: Context, input: never, each: (document: unknown) => void) => Promise<unknown>;

type Bound = {
    readonly confirm: ((input: never) => confirmation.Action) | undefined;
    readonly meta: Meta;
    readonly plan: ((context: Context, input: never) => Promise<Plan>) | undefined;
    readonly run: Run;
};

// invariant: a call fails only by a mode its declaration lists; a panic passes as it is, for the one place that
// serves calls to answer.
function declared(meta: Meta, thrown: unknown): unknown {
    if (isPanic(thrown)) {
        return thrown;
    }
    const held = failure.held(thrown);
    if (held !== undefined && meta.errors.some((mode) => mode.code === held.mode.code)) {
        return held;
    }
    return undeclared.because(meta.name, thrown);
}

// invariant: a call erases when its input gives the switch its declaration names, read as the call reads it; a yes
// alone never confirms it, whichever surface sent the yes.
function erases(meta: Meta, raw: string): boolean {
    return meta.erases !== '' && field(raw, meta.erases) === 'true';
}

function asked(bound: Bound, context: Context, raw: string, input: never): void {
    const { confirm, meta } = bound;
    const word = worded(meta, raw);
    if (confirm === undefined || (meta.when !== '' && !word)) {
        return;
    }
    if (word && !confirmation.isNamed(context)) {
        throw confirmation.wordNeeded.of(`${meta.word}: ${confirm(input).consequence}`);
    }
    if ((meta.names !== '' || erases(meta, raw)) && !confirmation.isNamed(context)) {
        throw confirmation.nameNeeded.of(confirm(input).consequence);
    }
    if (!confirmation.isGiven(context)) {
        throw confirmation.needed.of(confirm(input).consequence);
    }
}

function decoded(meta: Meta, raw: string): never {
    try {
        return decode(meta.inputs, meta.reads, raw) as never;
    } catch (error) {
        throw badInput.because(meta.name, error);
    }
}

async function invoked(bound: Bound, context: Context, raw: string, each?: (document: unknown) => void): Promise<unknown> {
    const { meta } = bound;
    const input = decoded(meta, raw);
    if (isPlanning(context)) {
        if (bound.plan === undefined) {
            throw badInput.of(`${meta.name}: it has no plan`);
        }
        return bound.plan(context, input).catch((error: unknown) => {
            throw declared(meta, error);
        });
    }
    asked(bound, context, raw, input);
    return bound.run(context, input, each ?? (() => undefined)).catch((error: unknown) => {
        throw declared(meta, error);
    });
}

function handler(bound: Bound): Handler {
    return {
        invoke: async (context, raw, each) => invoked(bound, context, raw, each),
        meta: () => bound.meta,
    };
}

function shaped(d: Declaration<Inputs, unknown>): Shape {
    return d as Shape;
}

export function bind<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>) => Promise<Out>,
): Handler {
    const shape = shaped(d as Declaration<Inputs, unknown>);
    return handler({
        confirm: shape.confirm,
        meta: metaOf(shape, { plans: false, watch: false }),
        plan: undefined,
        run: async (context, input) => run(context, input),
    });
}

// invariant: a call that plans answers, in a context that plans, what plan says it would do, before any word is asked
// of it, and runs nothing.
export function bindPlan<const I extends Inputs, Out>(
    d: Plans<I, Out>,
    run: (context: Context, input: InputOf<I>) => Promise<Out>,
    plan: (context: Context, input: InputOf<I>) => Promise<Plan>,
): Handler {
    const shape = shaped(d as Declaration<Inputs, unknown>);
    return handler({
        confirm: shape.confirm,
        meta: metaOf(shape, { plans: true, watch: false }),
        plan,
        run: async (context, input) => run(context, input),
    });
}

function watching<I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>, each: (document: Out) => void) => Promise<void>,
    follows: boolean,
): Handler {
    const shape = shaped(d as Declaration<Inputs, unknown>);
    const meta = metaOf(shape, { plans: false, watch: !follows });
    return handler({
        confirm: shape.confirm,
        meta: { ...meta, follows },
        plan: undefined,
        run: async (context, input, each) => {
            await run(context, input, each);
            return undefined;
        },
    });
}

export function bindWatch<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>, each: (document: Out) => void) => Promise<void>,
): Handler {
    return watching(d, run, false);
}

export function bindFollow<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>, each: (document: Out) => void) => Promise<void>,
): Handler {
    return watching(d, run, true);
}

// value: the calls a brick may ask of the bricks it needs: the program's own list, handed to each brick when it is
// composed and filled once every brick is.
export class Router {
    readonly handlers: Handler[] = [];

    list(...handlers: readonly Handler[]): void {
        this.handlers.push(...handlers);
    }
}

// invariant: a brick reaches another through that brick's contract alone: it names the declaration, and never sees
// what answers.
export async function ask<I extends Inputs, Out>(
    context: Context,
    router: Router,
    d: Declaration<I, Out>,
    input: InputOf<I>,
): Promise<Out> {
    const found = router.handlers.find((one) => one.meta().name === d.name);
    if (found === undefined) {
        throw unknown.of(d.name);
    }
    return (await found.invoke(context, marshal(input))) as Out;
}
