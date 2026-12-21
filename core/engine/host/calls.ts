import type { Call, Command } from '../../extension/command.ts';
import type { Extension } from '../../extension/extension.ts';
import { thisMac } from '../../extension/machine.ts';
import type { Machine } from '../../extension/machine.ts';
import { badInput, undeclared } from '../../kernel/call/call.ts';
import type { Handler, Meta } from '../../kernel/call/call.ts';
import { fold, keys, marshalMap } from '../../kernel/call/json.ts';
import { held as heldOf } from '../../kernel/call/meta.ts';
import {
    mismatch,
    named,
    nameNeeded,
    needed,
    typedOf,
} from '../../kernel/confirmation/confirmation.ts';
import { recordGuestTarget, recordTarget, targeting } from '../../kernel/confirmation/context.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { held as failureOf } from '../../kernel/failure/failure.ts';
import { noMachine, unreachable } from './modes.ts';
import { scoped } from './scoped.ts';

// value: how the core opens the machine a call names, before the extension hears of it.
export type Open = (context: Context, machine: string) => Promise<Machine>;

// value: the name This Mac has, as its first run gave it; found false when none was given.
export type Here = (context: Context) => Promise<readonly [name: string, found: boolean]>;

// value: the input every call of an extension reads first, the machine it acts on. The core adds it, so whether the
// rest of the input names a path of the Mac that answers (`here`) is read with it taken out, as the extension's own
// declaration reads its input.
export const machine = 'machine';

function absent(): never {
    throw new Error('the call is read for its declaration alone: no machine is open');
}

// value: the machine a call is bound to while only its declaration is read, where Go hands nil: it reaches nothing,
// and every reach of it is an error.
export const nowhere: Machine = {
    address: absent,
    configuration: absent,
    engine: absent,
    facts: absent,
    entries: absent,
    guest: absent,
    history: absent,
    home: absent,
    installed: absent,
    name: absent,
    read: absent,
    remember: absent,
    remove: absent,
    root: absent,
    run: absent,
    turn: absent,
    turnedOn: absent,
};

// value: every command of an extension: the one each written call carries, then the ones of the calls it owes.
export function commandsOf(e: Extension): readonly Command[] {
    const carried = (e.calls ?? []).flatMap((call) =>
        call.command === undefined ? [] : [call.command],
    );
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
        names: namesMachine(e, own) ? machine : own.names,
    };
}

// value: the machine an input names under `machine`, This Mac when it names none, and the rest of the input as the
// extension reads it, the machine taken out in any case.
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

// invariant: a name typed again for a call on This Mac gives the word when it is the name This Mac's first run gave it,
// or This Mac, the name `machines list` shows it by, whether a first run named it or not (E2E-FIX-A #12); any other name
// is refused before the machine is opened, and the refusal names the word it waited for.
async function namedHere(
    context: Context,
    here: Here | undefined,
    typed: string,
): Promise<Context> {
    const [given, held] = (await here?.(context)) ?? ['', false];
    const name = held ? given : thisMac;
    if (typed !== name && typed !== thisMac) {
        throw mismatch.of(`${typed}, where the command acts on ${name}`);
    }
    return named(context, typed);
}

// invariant: a machine the call could not reach, or that is not there, is said as every call on a machine declares it,
// whatever its extension declares: a call whose own declaration does not list the core's failure that reached it says
// that failure itself, never an undeclared one (plan amendment 118, SMOKE-REAL's S7: a plugin installed on a stopped
// machine). Any other failure the extension did not declare stays undeclared.
function reached(error: unknown): unknown {
    const failure = failureOf(error);
    const cause = failure?.mode.code === undeclared.code ? failureOf(failure.unwrap()) : undefined;
    return cause !== undefined &&
        (cause.mode.code === unreachable.code || cause.mode.code === noMachine.code)
        ? cause
        : error;
}

// value: whether a name is the one This Mac's first run gave it.
async function thisMacNamed(
    context: Context,
    here: Here | undefined,
    written: string,
): Promise<boolean> {
    const [given, found] = here === undefined ? ['', false] : await here(context);
    return found && given === written;
}

// invariant: the name This Mac's first run gave it names This Mac, exactly as `machines list` prints it, as its id does
// (plan amendment 157, LA-L8 F7). A name a machine of the fleet holds and This Mac's first run gave it as well names
// neither: it is refused once that machine is opened, before the call runs, so the same words never reach the machine
// one day and This Mac the next (LA-L9B read 4).
async function reaching(
    context: Context,
    asked: {
        readonly call: string;
        readonly here: Here | undefined;
        readonly open: Open;
        readonly written: string;
    },
): Promise<readonly [Context, Machine]> {
    const { here, open, written } = asked;
    const typed = typedOf(context);
    const onThisMac = async (): Promise<Context> =>
        typed === '' ? context : await namedHere(context, here, typed);
    if (written === thisMac) {
        const asMac = await onThisMac();
        return [asMac, await open(asMac, thisMac)];
    }
    let ofFleet: Machine;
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
    return [context, ofFleet];
}

// invariant: a call reads the machine its input names first, opens it, and hands the extension its scoped handle: the
// extension never reads the machine itself, and never reaches more than its grants.
// invariant: a call's declaration is read once, when first asked, though the engine asks it for every line it answers.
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
            const request = { call: own.name, here, open, written };
            const [asked, opened] = await reaching(context, request);
            try {
                const id = opened.name();
                if (id === thisMac) {
                    recordTarget(asked, thisMac);
                } else {
                    recordGuestTarget(asked, id);
                }
                const on = heldOf(raw, machine).length === 0 ? asked : targeting(asked);
                return await bound(scoped(e, opened)).invoke(on, rest, each);
            } catch (error) {
                const failure = failureOf(error);
                if (own.erases !== '' && failure?.mode.code === nameNeeded.code) {
                    throw nameNeeded.of(`${failure.subject} on ${written}`);
                }
                if (
                    failure !== undefined &&
                    failure.mode.code === needed.code &&
                    namesMachine(e, own)
                ) {
                    throw nameNeeded.of(failure.subject);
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
