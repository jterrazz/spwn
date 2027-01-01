import type { Action } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { held as heldFailure } from '../failure/failure.ts';
import { silent } from '../failure/mode.ts';
import { awaited, decoded, question } from './awaited.ts';
import type { Sight } from './awaited.ts';
import type { Declaration, Plans, Unplanned } from './declaration.ts';
import { decode, inputsOf } from './inputs.ts';
import type { InputOf, Inputs } from './inputs.ts';
import { marshal } from './json.ts';
import { badInput, metaOf, undeclared, unknown } from './meta.ts';
import type { Handler, Meta, Plan } from './meta.ts';
import { isPanic } from './panic.ts';
import { isPlanning } from './planning.ts';
import { spelledOf } from './spelled.ts';

export { asksFor } from './awaited.ts';
export type { Sight } from './awaited.ts';
export type { Acts, Confirms, Declaration, Fresh, Plans, Reads } from './declaration.ts';
export type { How, Input, InputOf, Inputs } from './inputs.ts';
export { told } from './inputs.ts';
export type { Handler, Marked, Meta, Plan } from './meta.ts';
export { isPanic } from './panic.ts';
export { isPlanning, planning, reading } from './planning.ts';
export { badInput, brick, field, undeclared, unknown, verb, worded, writtenOnce } from './meta.ts';

type Document = Readonly<Record<string, unknown>>;

// value: a call as it is bound, its declared types read once at the edge by `typed`, so that what runs below holds a
// document.
type Bound = {
    readonly confirm: ((input: Document) => Action) | undefined;
    readonly meta: Meta;
    readonly plan: ((context: Context, input: Document) => Promise<Plan>) | undefined;
    readonly run: (
        context: Context,
        input: Document,
        each: (document: unknown) => void,
    ) => Promise<unknown>;
    readonly sees?: ((context: Context, input: Document) => Promise<Seen>) | undefined;
};

// invariant: decode fills every declared input and nothing else, each with its declared kind.
function typed<I extends Inputs>(document: Document, inputs: I): document is InputOf<I> {
    return Object.keys(inputs).every((name) => name in document);
}

function input<I extends Inputs>(
    d: { readonly inputs: I; readonly name: string },
    document: Document,
): InputOf<I> {
    if (!typed(document, d.inputs)) {
        throw badInput.of(d.name);
    }
    return document;
}

// invariant: a call fails only by a mode its declaration lists, or by the one any call that asks a machine something can
// meet: a machine that answers nothing. A panic passes as it is, for the one place that serves calls to answer.
function declared(meta: Meta, thrown: unknown): unknown {
    if (isPanic(thrown)) {
        return thrown;
    }
    const found = heldFailure(thrown);
    if (
        found !== undefined &&
        [...meta.errors, silent].some(({ code }) => code === found.mode.code)
    ) {
        return found;
    }
    return undeclared.because(spelledOf(meta.name), thrown);
}

// value: what a call sees as it asks its word: words said after what it is about to do, the mark of the very thing it is
// about, or both, or the action itself where what it is about to do is other than its declaration says.
export type Seen = Action | Sight;

// invariant: a call asks the word its input requires before it runs, with what it sees at that moment, which it reads
// only to ask: a word given runs the call whatever it would have seen, at once, so calls run in the order they came.
// The mark of what it sees goes with the question, for the call to hold the word to it.
async function unanswered(
    bound: Bound,
    { context, document, raw }: { context: Context; document: Document; raw: string },
    [mode, consequence]: NonNullable<ReturnType<typeof awaited>>,
): Promise<unknown> {
    const found =
        (await bound.sees?.(context, document).catch((error: unknown) => {
            throw declared(bound.meta, error);
        })) ?? '';
    if (typeof found === 'string' || 'seen' in found) {
        return question(mode, consequence, found);
    }
    const [, instead] = awaited({ ...bound, confirm: () => found }, context, raw, document) ?? [];
    return mode.of(instead ?? consequence);
}

async function invoked(
    bound: Bound,
    context: Context,
    raw: string,
    each?: (document: unknown) => void,
): Promise<unknown> {
    const { meta, plan } = bound;
    const document = decoded(meta, raw);
    if (isPlanning(context)) {
        if (plan === undefined) {
            throw badInput.of(`${spelledOf(meta.name)}: it has no plan`);
        }
        return await plan(context, document).catch((error: unknown) => {
            throw declared(meta, error);
        });
    }
    const waits = awaited(bound, context, raw, document);
    if (waits !== undefined) {
        throw await unanswered(bound, { context, document, raw }, waits);
    }
    return await bound.run(context, document, each ?? (() => undefined)).catch((error: unknown) => {
        throw declared(meta, error);
    });
}

function handler(bound: Bound): Handler {
    return {
        invoke: async (context, raw, each) => await invoked(bound, context, raw, each),
        meta: () => bound.meta,
    };
}

// value: how a declaration is bound: whether it plans, whether it watches, and whether it follows.
type How = {
    readonly follows: boolean;
    readonly plans: boolean;
    readonly sees?: Bound['sees'];
    readonly watch: boolean;
};

// value: what a declaration says of an input as it is sent, and `unread` for one that does not read as its document.
function saysOf<I extends Inputs, Out, Said>(
    d: Declaration<I, Out>,
    says: (input: InputOf<I>) => Said,
    unread: Said,
): (raw: string) => Said {
    const [inputs] = inputsOf(d.inputs);
    return (raw) => {
        try {
            return says(input(d, decode(inputs, d.inputs, raw)));
        } catch {
            return unread;
        }
    };
}

function haltsOf<I extends Inputs, Out>(d: Declaration<I, Out>): Pick<Meta, 'halts'> {
    if (!('halts' in d) || d.halts === undefined) {
        return {};
    }
    return { halts: d.halts === true ? true : saysOf(d, d.halts, false) };
}

function scopeOf<I extends Inputs, Out>(d: Declaration<I, Out>): Pick<Meta, 'scope'> {
    const { scope } = d;
    if (scope === undefined || scope === 'never') {
        return scope === undefined ? {} : { scope };
    }
    const { needs, on = () => [], owner = () => false, spares = [] } = scope;
    return {
        scope: {
            needs,
            on: saysOf(d, on, []),
            owner: saysOf(d, owner, true),
            spares,
            tells: (answer) => answered(answer, d) && scope.tells(answer),
        },
    };
}

function composed<I extends Inputs, Out>(
    d: Declaration<I, Out>,
    how: How,
    run: Bound['run'],
    plan?: Bound['plan'],
): Handler {
    const { confirm } = d;
    const meta = metaOf(
        { ...d, confirms: confirm !== undefined, here: d.here !== undefined },
        { here: d.here && saysOf(d, d.here, true), plans: how.plans, watch: how.watch },
    );
    return handler({
        confirm: confirm === undefined ? undefined : (document) => confirm(input(d, document)),
        meta: {
            ...meta,
            follows: how.follows,
            ...('confirmationHelp' in d ? { confirmationHelp: d.confirmationHelp } : {}),
            ...('former' in d ? { former: d.former } : {}),
            ...haltsOf(d),
            ...scopeOf(d),
            ...(confirm === undefined
                ? {}
                : { shows: () => confirm(input(d, decoded(meta, '{}'))).shows === true }),
        },
        plan,
        run,
        sees: how.sees,
    });
}

function seeing<I extends Inputs, Out>(
    d: Declaration<I, Out>,
    sees: ((context: Context, input: InputOf<I>) => Promise<Seen>) | undefined,
): Bound['sees'] {
    return sees === undefined
        ? undefined
        : async (context, document) => await sees(context, input(d, document));
}

const once: How = { follows: false, plans: false, watch: false };

export function bind<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>) => Promise<Out>,
    sees?: (context: Context, input: InputOf<I>) => Promise<Seen>,
): Handler {
    return composed(
        d,
        { ...once, sees: seeing(d, sees) },
        async (context, document) => await run(context, input(d, document)),
    );
}

// invariant: a call that plans answers, in a context that plans, what plan says it would do, before any word is asked
// of it, and runs nothing.
export function bindPlan<const I extends Inputs, Out>(
    d: Plans<I, Out>,
    run: (context: Context, input: InputOf<I>) => Promise<Out>,
    plan: (context: Context, input: InputOf<I>) => Promise<Plan>,
    sees?: (context: Context, input: InputOf<I>) => Promise<Seen>,
): Handler {
    return composed(
        d,
        { ...once, plans: true, sees: seeing(d, sees) },
        async (context, document) => await run(context, input(d, document)),
        async (context, document) => await plan(context, input(d, document)),
    );
}

export function bindWatch<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>, each: (document: Out) => void) => Promise<void>,
): Handler {
    return composed(d, { ...once, watch: true }, async (context, document, each) => {
        await run(context, input(d, document), each);
    });
}

export function bindFollow<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>, each: (document: Out) => void) => Promise<void>,
): Handler {
    return composed(d, { ...once, follows: true }, async (context, document, each) => {
        await run(context, input(d, document), each);
    });
}

// value: the calls a brick may ask of the bricks it needs: the program's own list, handed to each brick when it is
// composed and filled once every brick is.
export class Router {
    readonly handlers: Handler[] = [];

    list(...handlers: readonly Handler[]): void {
        this.handlers.push(...handlers);
    }
}

// invariant: the handler listed under a declaration's name was bound from it, so it answers its document.
function answered<I extends Inputs, Out>(
    _answer: unknown,
    _d: Declaration<I, Out>,
): _answer is Out {
    return true;
}

// invariant: a brick reaches another through that brick's contract alone: it names the declaration, and never sees
// what answers.
export async function ask<I extends Inputs, Out>(
    context: Context,
    router: Router,
    d: Declaration<I, Out>,
    asking: InputOf<I>,
): Promise<Out> {
    const found = router.handlers.find((one) => one.meta().name === d.name);
    if (found === undefined) {
        throw unknown.of(d.name);
    }
    const answer = await found.invoke(context, marshal(asking));
    if (!answered(answer, d)) {
        throw unknown.of(d.name);
    }
    return answer;
}
