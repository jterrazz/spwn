import { isGiven, isNamed, nameNeeded, needed, wordNeeded } from '../confirmation/confirmation.ts';
import type { Action } from '../confirmation/confirmation.ts';
import type { Context } from '../confirmation/context.ts';
import { held as heldFailure } from '../failure/failure.ts';
import type { Declaration, Plans, Unplanned } from './declaration.ts';
import { decode, inputsOf } from './inputs.ts';
import type { InputOf, Inputs } from './inputs.ts';
import { marshal } from './json.ts';
import { badInput, field, metaOf, undeclared, unknown, worded } from './meta.ts';
import type { Handler, Meta, Plan } from './meta.ts';
import { isPanic } from './panic.ts';
import { isPlanning } from './planning.ts';

export type { Acts, Confirms, Declaration, Plans, Reads } from './declaration.ts';
export type { How, Input, InputOf, Inputs } from './inputs.ts';
export { told } from './inputs.ts';
export type { Handler, Meta, Plan } from './meta.ts';
export { isPanic } from './panic.ts';
export { isPlanning, planning, reading } from './planning.ts';
export {
    badInput,
    brick,
    field,
    undeclared,
    unknown,
    verb,
    worded,
    writtenOnce,
} from './meta.ts';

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

// invariant: a call fails only by a mode its declaration lists; a panic passes as it is, for the one place that
// serves calls to answer.
function declared(meta: Meta, thrown: unknown): unknown {
    if (isPanic(thrown)) {
        return thrown;
    }
    const found = heldFailure(thrown);
    if (found !== undefined && meta.errors.some((mode) => mode.code === found.mode.code)) {
        return found;
    }
    return undeclared.because(meta.name, thrown);
}

// invariant: a call erases when its input gives its switch, read as the call reads it; a yes alone never confirms it.
function erases(meta: Meta, raw: string): boolean {
    return meta.erases !== '' && field(raw, meta.erases) === 'true';
}

// invariant: a conditional yes follows the one argument as the call itself reads it. The call already holds
// the decoded document. Observers given only the wire input use the same decoder for a conditional yes.
export function asksFor(meta: Meta, source: Document | string): boolean {
    if (meta.yesFor === undefined) {
        return true;
    }
    const document = typeof source === 'string' ? decoded(meta, source) : source;
    const positional = meta.inputs.find((one) => one.argument);
    const argument = positional === undefined ? undefined : document[positional.name];
    return typeof argument !== 'string' || meta.yesFor.includes(argument);
}

// invariant: a call asks the word its input requires before it runs. A preview runs nothing.
function asked(bound: Bound, context: Context, raw: string, document: Document): void {
    const { confirm, meta } = bound;
    const word = worded(meta, raw);
    if (confirm === undefined || (meta.when !== '' && !word) || !asksFor(meta, document)) {
        return;
    }
    const action = confirm(document);
    if (action.shows === true) {
        return;
    }
    if (word && !isNamed(context)) {
        throw wordNeeded.of(`${meta.word}: ${action.consequence}`);
    }
    if ((meta.names !== '' || erases(meta, raw)) && !isNamed(context)) {
        throw nameNeeded.of(action.consequence);
    }
    if (!isGiven(context)) {
        throw needed.of(action.consequence);
    }
}

function decoded(meta: Meta, raw: string): Document {
    try {
        return decode(meta.inputs, meta.declared, raw);
    } catch (error) {
        throw badInput.because(meta.name, error);
    }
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
            throw badInput.of(`${meta.name}: it has no plan`);
        }
        return await plan(context, document).catch((error: unknown) => {
            throw declared(meta, error);
        });
    }
    asked(bound, context, raw, document);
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
type How = { readonly follows: boolean; readonly plans: boolean; readonly watch: boolean };

function hereOf<I extends Inputs>(
    d: Declaration<I, unknown>,
): ((raw: string) => boolean) | undefined {
    const { here } = d;
    if (here === undefined) {
        return undefined;
    }
    const [inputs] = inputsOf(d.inputs);
    return (raw) => {
        try {
            return here(input(d, decode(inputs, d.inputs, raw)));
        } catch {
            return true;
        }
    };
}

function composed<I extends Inputs>(
    d: Declaration<I, unknown>,
    how: How,
    run: Bound['run'],
    plan?: Bound['plan'],
): Handler {
    const { confirm } = d;
    const meta = metaOf(
        { ...d, confirms: confirm !== undefined, here: d.here !== undefined },
        { here: hereOf(d), plans: how.plans, watch: how.watch },
    );
    return handler({
        confirm: confirm === undefined ? undefined : (document) => confirm(input(d, document)),
        meta: {
            ...meta,
            follows: how.follows,
            ...('confirmationHelp' in d ? { confirmationHelp: d.confirmationHelp } : {}),
            ...(confirm === undefined
                ? {}
                : { shows: () => confirm(input(d, decoded(meta, '{}'))).shows === true }),
        },
        plan,
        run,
    });
}

const once: How = { follows: false, plans: false, watch: false };

export function bind<const I extends Inputs, Out>(
    d: Unplanned<I, Out>,
    run: (context: Context, input: InputOf<I>) => Promise<Out>,
): Handler {
    return composed(d, once, async (context, document) => await run(context, input(d, document)));
}

// invariant: a call that plans answers, in a context that plans, what plan says it would do, before any word is asked
// of it, and runs nothing.
export function bindPlan<const I extends Inputs, Out>(
    d: Plans<I, Out>,
    run: (context: Context, input: InputOf<I>) => Promise<Out>,
    plan: (context: Context, input: InputOf<I>) => Promise<Plan>,
): Handler {
    return composed(
        d,
        { ...once, plans: true },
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
