import { bind as bindCall } from '../kernel/call/call.ts';
import type { InputOf, Inputs } from '../kernel/call/call.ts';
import type { Unplanned } from '../kernel/call/declaration.ts';
import { marshal } from '../kernel/call/json.ts';
import { declare, read as readSection } from '../kernel/configuration/configuration.ts';
import type { Fields, Shaped } from '../kernel/configuration/configuration.ts';
import type { Context } from '../kernel/confirmation/context.ts';
import type { Wired } from '../kernel/schema/schema.ts';
import { closed } from './closed.ts';
import type { Call, Command } from './command.ts';
import type { Kind } from './concepts.ts';
import { Key } from './key.ts';
import type { Prepared, Removal } from './key.ts';
import type { Machine } from './machine.ts';
import { named, refusal, strict } from './strict.ts';
import type { Handler, Section, Step } from './vocabulary.ts';

// value: a call as it is defined: its declaration, what answers it, and how the command line offers it, the name of the
// call written once, by its declaration.
type CallDefinition<I extends Inputs, Out> = {
    readonly declaration: Unplanned<I, Out>;
    readonly run: (context: Context, machine: Machine, input: InputOf<I>) => Promise<Out>;
    readonly command?: Omit<Command, 'call'>;
};

// invariant: a handler reads a document and the machine it is called for, and answers a document.
export function defineCall<const I extends Inputs, Out>(definition: CallDefinition<I, Out>): Call {
    closed('defineCall', 'a call', definition, ['command', 'declaration', 'run']);
    const { command, declaration, run } = definition;
    const bound = (machine: Machine): Handler =>
        bindCall(declaration, async (context, input) => await run(context, machine, input));
    return command === undefined
        ? bound
        : Object.assign(bound, { command: { ...command, call: declaration.name } });
}

// value: the section an extension declares by its keys, which the core names after the extension.
export function configured<const F extends Fields>(fields: F, summary: string): Section<F> {
    return declare('', summary, fields);
}

// value: the configuration of the extension a handler is called for, in the shape that declared it.
export function configurationOf<F extends Fields>(
    section: Section<F>,
    machine: Machine,
): Shaped<F> {
    return readSection(section, machine.configuration());
}

// invariant: a wanted document that is not the key's own is refused before the plan is asked.
export function keyOf<Wanted>(
    wanted: Wired<Wanted>,
    name: string,
    plan: (context: Context, machine: Machine, wanted: Wanted) => Promise<readonly Step[]>,
): Key {
    return new Key({
        accepts: (raw) => refusal(() => strict(raw, wanted)),
        name,
        plan: async (context, machine, raw) => await plan(context, machine, strict(raw, wanted)),
    });
}

// value: the same key, which also takes back by name the items its last document listed and the wanted one does not.
export function removingOf<Wanted>(
    wanted: Wired<Wanted>,
    k: Key,
    items: (document: Wanted) => readonly string[],
    remove: (
        context: Context,
        machine: Machine,
        items: readonly string[],
    ) => Promise<readonly Removal[]>,
): Key {
    return new Key(k, { items: (raw) => items(strict(raw, wanted)), remove });
}

// value: a key whose owner carries out its own steps: items names what a document lists, and prepare answers one plan
// for the wanted document, none when the file no longer holds the key, and the items to take back. Its plan is the
// steps prepare answers for the wanted document alone, so `diff` and a validation read it as any other key.
export function preparedOf<Wanted>(
    wanted: Wired<Wanted>,
    name: string,
    items: (document: Wanted) => readonly string[],
    prepare: (
        context: Context,
        machine: Machine,
        wanted: undefined | Wanted,
        gone: readonly string[],
    ) => Promise<Prepared>,
): Key {
    const read = (raw: string): undefined | Wanted =>
        raw === '' || raw === 'null' ? undefined : strict(raw, wanted);
    const prepared = async (
        context: Context,
        machine: Machine,
        raw: string,
        gone: readonly string[],
    ): Promise<Prepared> => await prepare(context, machine, read(raw), gone);
    return new Key({
        accepts: (raw) => refusal(() => read(raw)),
        items: (raw) => {
            const document = read(raw);
            return document === undefined ? [] : items(document);
        },
        name,
        plan: async (context, machine, raw) => {
            const planned = await prepared(context, machine, raw, []);
            return planned.steps;
        },
        prepare: prepared,
    });
}

export function kindOf<Document>(
    document: Wired<Document>,
    name: string,
    shipped: ReadonlyMap<string, Uint8Array>,
): Kind {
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

// invariant: a document is remembered in the shape its history is read back in.
export async function remember(
    context: Context,
    machine: Machine,
    history: string,
    document: unknown,
): Promise<void> {
    await machine.remember(context, history, marshal(document));
}

export async function historyOf<Document>(
    document: Wired<Document>,
    context: Context,
    machine: Machine,
    history: string,
): Promise<Document[]> {
    const kept = await machine.history(context, history);
    return kept.map((raw) => named(history, () => strict(raw, document)));
}
