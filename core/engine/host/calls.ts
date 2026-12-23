import type { Call, Command } from '../../extension/command.ts';
import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Machine } from '../../extension/machine.ts';
import { question } from '../../kernel/call/awaited.ts';
import { badInput, isPlanning, undeclared } from '../../kernel/call/call.ts';
import type { Handler, Meta } from '../../kernel/call/call.ts';
import { foreseen, isPlan } from '../../kernel/call/foreseen.ts';
import { fold, keys, marshalMap } from '../../kernel/call/json.ts';
import { held as heldOf } from '../../kernel/call/meta.ts';
import { nameNeeded, needed, typedOf } from '../../kernel/confirmation/confirmation.ts';
import { recordTarget, targeting } from '../../kernel/confirmation/context.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { asksPerson, itself, markOf, recognised } from '../../kernel/confirmation/known.ts';
import type { Known } from '../../kernel/confirmation/known.ts';
import { held as failureOf } from '../../kernel/failure/failure.ts';
import type { FailureError } from '../../kernel/failure/failure.ts';
import { badSwitches, noMachine, unreachable } from './modes.ts';
import { asksMachine, namedHere, thisMacNamed } from './named.ts';
import type { Here } from './named.ts';
import { nowhere } from './nowhere.ts';
import { scoped } from './scoped.ts';

// value: how the core opens the machine a call names, before the extension hears of it.
type Opened = Machine & { readonly display?: string; readonly known?: Known };
export type Open = (context: Context, machine: string) => Promise<Opened>;

// value: the host adds this selector and strips it before the extension checks local paths.
export const machine = 'machine';

// value: every command of an extension: the one each written call carries, then the ones of the calls it owes.
export function commandsOf(e: Extension): readonly Command[] {
    const carried = (e.calls ?? []).flatMap((call) => call.command ?? []);
    return [...carried, ...(e.commands ?? [])];
}

// invariant: a call whose command asks a name typed and whose declaration names none, though it asks before it runs,
// asks the machine's: what it changes is the machine itself, and the name typed again is the one `--on` gives.
function namesMachine(e: Extension, meta: Meta): boolean {
    return (
        meta.confirms &&
        meta.names === '' &&
        meta.word === '' &&
        commandsOf(e).some((one) => one.call === meta.name && (one.names ?? false))
    );
}

// value: a document's keys and values as Go decodes it into a map of raw values: the last writing of a key wins, a
// null is no map, and what is no document is an error.
function fieldsOf(raw: string): null | ReadonlyMap<string, string> {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null) {
        return null;
    }
    const written = keys(raw);
    if (written === undefined) {
        throw new TypeError('json: the input is no document');
    }
    return new Map(written.map((one) => [one.key, one.raw]));
}

function hereOf(names: (raw: string) => boolean): (raw: string) => boolean {
    return (raw) => {
        let fields: null | ReadonlyMap<string, string> = new Map();
        if (raw !== '') {
            try {
                fields = fieldsOf(raw);
            } catch {
                return true;
            }
        }
        const rest =
            fields === null ? 'null' : marshalMap([...fields].filter(([key]) => key !== machine));
        return names(rest);
    };
}

function metaOf(e: Extension, own: Meta): Meta {
    return {
        ...own,
        errors: [...own.errors, noMachine, unreachable],
        far: own.far || commandsOf(e).some((one) => one.call === own.name && (one.far ?? false)),
        here: own.here === undefined ? undefined : hereOf(own.here),
        inputs: [
            {
                argument: false,
                help: 'the machine it acts on; This Mac, or the one spwn use chose, when it is left out',
                many: false,
                name: machine,
                on: true,
                optional: false,
                rest: false,
                short: '',
                switch: false,
            },
            ...own.inputs,
        ],
        knows: machine,
        names: namesMachine(e, own) ? machine : own.names,
    };
}

// value: the selector, defaulting to This Mac, and the extension's input without it.
function split(name: string, raw: string): readonly [string, string] {
    let fields: null | ReadonlyMap<string, string> = new Map();
    if (raw !== '') {
        try {
            fields = fieldsOf(raw);
        } catch (error) {
            throw badInput.because(name, error);
        }
    }
    const given = heldOf(raw, machine);
    if (given.length > 1) {
        throw badInput.of(`${name}: the machine is named twice`);
    }
    const [one] = given;
    let opened = thisMac;
    if (one !== undefined && one !== 'null') {
        const parsed: unknown = JSON.parse(one);
        if (typeof parsed !== 'string') {
            throw badInput.because(name, new TypeError('json: the machine is no text'));
        }
        opened = parsed;
    }
    const rest =
        fields === null
            ? 'null'
            : marshalMap([...fields].filter(([key]) => fold(key) !== fold(machine)));
    return [opened, rest];
}

// value: the failures of the core any call on a machine may meet, whatever its extension declares: a machine not there
// or not reached, and a line of the followed file that cannot be read for the extension.
const ofCore = new Set([badSwitches.code, noMachine.code, unreachable.code]);

// invariant: a failure of the core any call on a machine may meet is said as itself, never as an undeclared one (plan
// amendment 118, SMOKE-REAL's S7: a plugin installed on a stopped machine). Any other stays undeclared.
function reached(error: unknown): unknown {
    const failure = failureOf(error);
    const cause = failure?.mode.code === undeclared.code ? failureOf(failure.unwrap()) : undefined;
    return cause !== undefined && ofCore.has(cause.mode.code) ? cause : error;
}

// invariant: This Mac also answers to its first-run name (plan amendment 157, LA-L8 F7).
// If a guest shares that name, refuse the call before acting on either (LA-L9B read 4).
async function reaching(
    context: Context,
    asked: {
        readonly call: string;
        readonly here: Here | undefined;
        readonly judges: boolean;
        readonly open: Open;
        readonly written: string;
    },
): Promise<readonly [Context, Opened]> {
    const { here, open, written } = asked;
    const typed = typedOf(context);
    const onThisMac = async (): Promise<Context> =>
        typed === '' ? context : await namedHere(context, here, typed);
    if (written === thisMac) {
        const asMac = await onThisMac();
        return [asMac, await open(asMac, thisMac)];
    }
    let ofFleet: Opened;
    try {
        ofFleet = await open(context, written);
    } catch (error) {
        if (
            failureOf(error)?.mode.code !== noMachine.code ||
            !(await thisMacNamed(context, here, written))
        ) {
            throw error;
        }
        const aliased = await onThisMac();
        return [aliased, await open(aliased, thisMac)];
    }
    if (await thisMacNamed(context, here, written)) {
        throw badInput.of(
            `${asked.call}: ${written} names a machine and This Mac alike; rename the machine with machines edit`,
        );
    }
    const known = ofFleet.known ?? itself(written);
    return [asked.judges ? recognised(context, known) : context, ofFleet];
}

// invariant: the plan of a call confirmed by the name of its machine carries the mark of that machine, the very one the
// name typed is judged with, so a yes to the plan of one never fits another that took its name.
function ofMachine(plan: unknown, opened: Opened): unknown {
    const seen = opened.known?.seen ?? markOf('', opened.name());
    return typeof plan === 'object' && plan !== null && seen !== '' ? { seen, ...plan } : plan;
}

function onTarget(context: Context, own: Meta, opened: Opened, raw: string): Context {
    const [selector] = heldOf(raw, machine);
    if (selector === undefined) {
        return context;
    }
    if (own.confirms && selector !== 'null' && opened.display !== undefined) {
        recordTarget(context, own.name, opened.display);
    }
    return targeting(context);
}

// value: the mark of a question a person is about to be asked; none for a script, which is told the option to give.
function seenOf(context: Context, { seen }: { readonly seen: string }): string {
    return asksPerson(context) ? seen : '';
}

// value: what a call that waits for its word asks a person: what it saw itself, or else its plan as it is now, for their
// word to be held to it. A call that takes the mark of its plan as an input holds itself to it.
async function questionOf(
    own: Meta,
    context: Context,
    failure: FailureError,
    plan: (context: Context) => Promise<unknown>,
): Promise<FailureError> {
    const waits = failure.mode.code === needed.code || failure.mode.code === nameNeeded.code;
    const holds = failure.seen !== '' || own.inputs.some((one) => one.name === 'seen');
    if (!waits || !own.plans || holds) {
        return failure;
    }
    const found = await foreseen(context, async (on) => {
        const answer = await plan(on);
        if (!isPlan(answer)) {
            throw badInput.of(`${own.name}: it has no plan`);
        }
        return answer;
    });
    return question(failure.mode, failure.subject, found);
}

// invariant: the host opens the named machine before handing the extension a scoped handle.
// invariant: read the declaration once, even when the engine asks again for each reply.
function onMachine(
    e: Extension,
    bound: Call,
    open: Open | undefined,
    here: Here | undefined,
): Handler {
    let declared: Meta | undefined;
    let meta: Meta | undefined;
    const ownOf = (): Meta => (declared ??= bound(nowhere).meta());
    return {
        invoke: async (context, raw, each) => {
            const own = ownOf();
            const [written, rest] = split(own.name, raw);
            if (open === undefined) {
                throw new Error(`${own.name}: the host was given no way to open a machine`);
            }
            const judges = namesMachine(e, own) || asksMachine(own, rest);
            const request = { call: own.name, here, judges, open, written };
            const [asked, opened] = await reaching(context, request);
            const call = bound(scoped(e, opened));
            const ask = async (): Promise<unknown> => {
                try {
                    return await call.invoke(onTarget(asked, own, opened, raw), rest, each);
                } catch (error) {
                    const waits = failureOf(error);
                    throw waits === undefined
                        ? error
                        : await questionOf(
                              own,
                              asked,
                              waits,
                              async (on) => await call.invoke(on, rest),
                          );
                }
            };
            try {
                const answer = await ask();
                return isPlanning(asked) && namesMachine(e, own)
                    ? ofMachine(answer, opened)
                    : answer;
            } catch (error) {
                const failure = failureOf(error);
                if (own.erases !== '' && failure?.mode.code === nameNeeded.code) {
                    throw nameNeeded.asking(
                        `${failure.subject} on ${written}`,
                        seenOf(asked, failure),
                    );
                }
                if (failure?.mode.code === needed.code && namesMachine(e, own)) {
                    throw nameNeeded.asking(failure.subject, seenOf(asked, failure));
                }
                throw reached(error);
            }
        },
        meta: () => (meta ??= metaOf(e, ownOf())),
    };
}

// value: the calls of an extension as the program hears them, each on the machine `--on` names, This Mac by default.
export function calls(
    e: Extension,
    open: Open | undefined,
    here: Here | undefined,
): readonly Handler[] {
    return (e.calls ?? []).map((bound) => onMachine(e, bound, open, here));
}
