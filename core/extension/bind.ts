import { bind as bindCall, bindPlan } from '../kernel/call/call.ts';
import type { InputOf, Inputs, Plan, Sight } from '../kernel/call/call.ts';
import type { Plans, Unplanned } from '../kernel/call/declaration.ts';
import { marshal } from '../kernel/call/json.ts';
import { declare, read as readSection } from '../kernel/configuration/configuration.ts';
import type { Fields, Shaped } from '../kernel/configuration/configuration.ts';
import { managerOutput } from '../kernel/confirmation/context.ts';
import type { Context } from '../kernel/confirmation/context.ts';
import type { Wired } from '../kernel/schema/schema.ts';
import { closed, closedCommand, commandFields } from './closed.ts';
import type { Call, Command, Each, Fanned } from './command.ts';
import type { Kind } from './concepts.ts';
import type { Machine } from './machine.ts';
import { named, readerOf, refusal, strict } from './strict.ts';
import type { Handler, Section } from './vocabulary.ts';

type Answers<I extends Inputs, Out> = {
    readonly run: (context: Context, machine: Machine, input: InputOf<I>) => Promise<Out>;
    readonly command?: Omit<Command, 'call' | 'fans'>;
    // value: one answer out of what every machine answered, those that could not be read said in it: a read that gives
    // it is made of every machine when none is named.
    readonly joins?: (read: readonly Fanned<Out>[]) => Out;
    // value: what the call sees of the machine as it asks for the word it waits for, said after what it is about to
    // do, or the mark of the very thing it would destroy, which `run` holds against that thing by `unchanged`; it
    // changes nothing, and nothing is said for an empty sentence.
    readonly sees?: (context: Context, machine: Machine, input: InputOf<I>) => Promise<Sight>;
};

type Foretold<I extends Inputs, Out> = Answers<I, Out> & {
    readonly declaration: Plans<I, Out>;
    readonly plan: (context: Context, machine: Machine, input: InputOf<I>) => Promise<Plan>;
};

// value: a call as it is defined: its declaration, what answers it, and how the command line offers it, the name of the
// call written once, by its declaration; and, for a declaration marked `plans`, what it would do, which `--plan` answers.
type CallDefinition<I extends Inputs, Out> =
    | (Answers<I, Out> & { readonly declaration: Unplanned<I, Out>; readonly plan?: never })
    | Foretold<I, Out>;

// value: a read made of every machine, one handler over them all.
function fannedOf<const I extends Inputs, Out>(
    { declaration, run }: Answers<I, Out> & { readonly declaration: Unplanned<I, Out> },
    joins: (read: readonly Fanned<Out>[]) => Out,
): (each: Each) => Handler {
    return (each) =>
        bindCall(declaration, async (context, input) =>
            joins(await each(context, async (on, machine) => await run(on, machine, input))),
        );
}

// invariant: a handler reads a document and the machine it is called for, and answers a document. A call bound with a
// plan its declaration does not mark, or marked with a plan it does not give, is refused when it is bound.
export function defineCall<const I extends Inputs, Out>(definition: CallDefinition<I, Out>): Call {
    closed('defineCall', 'a call', definition, [
        'command',
        'declaration',
        'joins',
        'plan',
        'run',
        'sees',
    ]);
    const { command, declaration, joins, run, sees } = definition;
    if (joins !== undefined && declaration.mark !== 'reads') {
        throw new TypeError(`defineCall: ${declaration.name} joins and is no read`);
    }
    if (command !== undefined) {
        closedCommand(
            'defineCall',
            command,
            commandFields.filter((field) => field !== 'call'),
        );
    }
    const bound = (machine: Machine): Handler =>
        definition.plan === undefined
            ? bindCall(
                  definition.declaration,
                  async (context, input) => await run(context, machine, input),
                  sees && (async (context, input) => await sees(context, machine, input)),
              )
            : bindPlan(
                  definition.declaration,
                  async (context, input) => await run(context, machine, input),
                  async (context, input) => await definition.plan(context, machine, input),
                  sees && (async (context, input) => await sees(context, machine, input)),
              );
    return command === undefined
        ? bound
        : Object.assign(bound, {
              command: {
                  ...command,
                  call: declaration.name,
                  ...(joins === undefined ? {} : { fans: true }),
              },
              ...(joins === undefined || definition.plan !== undefined
                  ? {}
                  : { fanned: fannedOf(definition, joins) }),
          });
}

// value: a section as it is defined: its keys, and what it is for in one sentence.
type ConfigurationDefinition<F extends Fields> = {
    readonly fields: F;
    readonly summary: string;
};

// value: the section an extension declares by its keys, which the core names after the extension.
export function defineConfiguration<const F extends Fields>(
    definition: ConfigurationDefinition<F>,
): Section<F> {
    closed('defineConfiguration', 'a configuration', definition, ['fields', 'summary']);
    return declare('', definition.summary, definition.fields);
}

// value: the configuration of the extension a handler is called for, in the shape that declared it.
export function configurationOf<F extends Fields>(
    section: Section<F>,
    machine: Machine,
): Shaped<F> {
    return readSection(section, machine.configuration());
}

// value: a kind as it is defined: its name, the document an entry of it is, and the entries it ships, each file by its
// path below `store/<kind>/`.
type KindDefinition<Document> = {
    readonly name: string;
    readonly document: Wired<Document>;
    readonly shipped: ReadonlyMap<string, Uint8Array>;
};

// invariant: an entry is one of the kind when its document is read strictly as the kind's.
export function defineKind<Document>(definition: KindDefinition<Document>): Kind {
    closed('defineKind', 'a kind', definition, ['document', 'name', 'shipped']);
    const { document, name, shipped } = definition;
    return { accepts: (raw) => refusal(() => strict(raw, document)), name, shipped };
}

export async function entriesOf<Document>(
    document: Wired<Document>,
    context: Context,
    machine: Machine,
    kind: string,
): Promise<Document[]> {
    const entries = await machine.entries(context, kind);
    return entries.map((entry) => named(entry.name, () => strict(entry.document, document)));
}

// invariant: one sentence the journal keeps beside the act that says it, for an act whose name alone does not say what it
// did. It is screened of secrets and bounded as every output there is, and says nothing outside an act.
export function noted(context: Context, sentence: string): void {
    managerOutput(context, { output: sentence });
}

// invariant: a document is remembered in the shape its history is read back in.
export async function remember(
    context: Context,
    machine: Machine,
    history: string,
    document: unknown,
): Promise<void> {
    await machine.remember(context, history, marshal(document));
}

// value: a history of which some documents alone are read: what `chosen` leaves out is neither read nor refused.
export type Chosen = {
    readonly chosen: (kept: readonly string[]) => readonly string[];
    readonly name: string;
};

export async function historyOf<Document>(
    document: Wired<Document>,
    context: Context,
    machine: Machine,
    history: Chosen | string,
): Promise<Document[]> {
    const { chosen, name } =
        typeof history === 'string'
            ? { chosen: (all: readonly string[]) => all, name: history }
            : history;
    const kept = await machine.history(context, name);
    const read = readerOf(document);
    return chosen(kept).map((raw) => named(name, () => read(raw)));
}
