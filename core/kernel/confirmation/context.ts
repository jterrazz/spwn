import { hidden } from '../secret/hidden.ts';
import { managerText } from '../secret/screen.ts';
// value: what a call is asked in, handed by hand where Go hands a `context.Context`: the signal that ends it, and the
// values the kernel's bricks put in it, each under a key of its own brick. A context is never changed: each value
// added is a new context.
export type Context = {
    readonly signal: AbortSignal;
    readonly values: ReadonlyMap<symbol, unknown>;
};

export function background(): Context {
    return { signal: new AbortController().signal, values: new Map() };
}

export function withValue(context: Context, key: symbol, held: unknown): Context {
    return { signal: context.signal, values: new Map([...context.values, [key, held]]) };
}

export function value(context: Context, key: symbol): unknown {
    return context.values.get(key);
}

// value: a context that ends when its parent ends or when the function it is handed with is called.
export function withCancel(context: Context): readonly [Context, () => void] {
    const ended = new AbortController();
    return [
        { signal: AbortSignal.any([context.signal, ended.signal]), values: context.values },
        () => {
            ended.abort();
        },
    ];
}

const stopKey = Symbol('context.stop');
const takenKey = Symbol('context.stop taken');

type Take = () => void;

function takes(held: unknown): held is Take {
    return typeof held === 'function';
}

// invariant: a stop is what a person asks of an act, and never what a hang-up, a cut line or an engine that ends says:
// those end the signal of the context alone. An act that can stop half way reads it; any other runs to its end. Asking
// it answers whether the act ends by it.
export function withStop(context: Context): readonly [Context, () => boolean] {
    const asked = new AbortController();
    let taken = false;
    const take: Take = () => {
        taken = true;
    };
    return [
        withValue(withValue(context, stopKey, asked.signal), takenKey, take),
        () => {
            asked.abort();
            return taken;
        },
    ];
}

// value: the signal that says a person asked this act to stop; none for an act nobody can ask it of.
export function stopOf(context: Context): AbortSignal | undefined {
    const held = value(context, stopKey);
    return held instanceof AbortSignal ? held : undefined;
}

// value: the word of an act that a stop reached and that ends by it, said as it hears the stop, so whoever asked it is
// answered whether it took.
export function takesStop(context: Context): void {
    const held = value(context, takenKey);
    if (takes(held)) {
        held();
    }
}

const readingKey = Symbol('context.reading');

// value: how long a command run on a guest as a reading is given to answer, in milliseconds: an agent that answers
// does so well within it, so one that does not is read as silent.
export const readingTime = 2000;

// value: a context whose guest commands are readings, given that time each, and none run while its agent is silent.
export function asReading(context: Context, within: number = readingTime): Context {
    return withValue(context, readingKey, within);
}

// value: the time a reading is given in this context; none where its commands are acts.
export function readingWithin(context: Context): number | undefined {
    const within = value(context, readingKey);
    return typeof within === 'number' ? within : undefined;
}

const lookKey = Symbol('context.look');

// value: a context whose answer is only shown, never agreed nor acted on, so what an earlier look read may answer it.
export function asLook(context: Context): Context {
    return withValue(context, lookKey, true);
}

export function looks(context: Context): boolean {
    return value(context, lookKey) === true;
}

const transcript = Symbol('manager output');
const limit = 16_384;

class Transcript {
    readonly above: Transcript | undefined;
    readonly call: string | undefined;
    part?: string;
    // value: whether the act reached what holds the names of secrets.
    reached = false;
    readonly secret: boolean;
    target?: null | string;
    text = '';

    constructor(call: string | undefined, secret: boolean, above: Transcript | undefined) {
        this.above = above;
        this.call = call;
        this.secret = secret;
    }

    // invariant: an act that names a secret and was not declared to says so in place of every word of its line.
    said(text: string): string {
        return this.reached && !this.secret && text !== '' ? hidden : text;
    }
}

// value: a context that keeps what an act says for its line; `secret` for a call declared to name one.
export function recording(context: Context, call?: string, secret = false): Context {
    const above = value(context, transcript);
    const outer = above instanceof Transcript ? above : undefined;
    return withValue(context, transcript, new Transcript(call, secret, outer));
}

// invariant: only the journaled act may name its target. Conflicting names leave it permanently absent.
export function recordTarget(context: Context, call: string, name: string): void {
    const held = value(context, transcript);
    if (held instanceof Transcript && held.call === call) {
        held.target = held.target === undefined || held.target === name ? name : null;
    }
}

// invariant: the act of this context, and each act that asked it, names a secret, whatever its name and its inputs say.
export function namesSecret(context: Context): void {
    let held = value(context, transcript);
    while (held instanceof Transcript) {
        held.reached = true;
        held = held.above;
    }
}

// invariant: the name of a secret, and of the machine approved for it, are told to a reader at this Mac by a call
// declared to name one alone: that declaration is what hides both from every other device.
export function recordSecret(
    context: Context,
    call: string,
    named: { readonly machine?: string | undefined; readonly secret: string },
): void {
    const held = value(context, transcript);
    if (!(held instanceof Transcript) || held.call !== call) {
        return;
    }
    held.reached = true;
    managerOutput(context, { output: named.secret });
    if (named.machine !== undefined) {
        recordTarget(context, call, named.machine);
    }
}

// value: what the journaled act did of its call: the whole, or the names of the parts it was asked alone.
export function recordPart(context: Context, call: string, part: string): void {
    const held = value(context, transcript);
    if (held instanceof Transcript && held.call === call) {
        held.part = part;
    }
}

export function recordedPart(context: Context): string | undefined {
    const held = value(context, transcript);
    return held instanceof Transcript && held.part !== undefined ? held.said(held.part) : undefined;
}

export function recordedTarget(context: Context): string | undefined {
    const held = value(context, transcript);
    const target = held instanceof Transcript ? held.target : undefined;
    return typeof target === 'string' && held instanceof Transcript ? held.said(target) : undefined;
}

export function managerOutput(
    context: Context,
    ran: { readonly output: string; readonly errors?: string },
): void {
    const held = value(context, transcript);
    if (!(held instanceof Transcript) || held.text.length >= limit) {
        return;
    }
    const lines = [ran.output, ran.errors ?? '']
        .filter((line) => line !== '')
        .map((line) => managerText(line));
    if (lines.length === 0) {
        return;
    }
    const combined = [held.text, ...lines].filter((line) => line !== '').join('\n');
    held.text = combined.length > limit ? `${combined.slice(0, limit - 1)}…` : combined;
}

export function recordedOutput(context: Context): string {
    const held = value(context, transcript);
    return held instanceof Transcript ? held.said(held.text) : '';
}

const maintenance = Symbol('maintenance');

// value: asked of a work of the engine's own by an act that wants what it holds: whether it lets go of it now.
type Gives = () => boolean;

// value: what takes the engine for a work of its own: the guests it names, or, naming none, the turn and the store of the
// images whole; it answers what lets go, none when any of it is held.
type Acquire = (guests?: readonly string[], gives?: Gives) => (() => void) | undefined;

export function withMaintenance(context: Context, acquire: Acquire): Context {
    return withValue(context, maintenance, acquire);
}

function supplied(held: unknown): held is Acquire {
    return typeof held === 'function';
}

export function exclusiveMaintenance(
    context: Context,
    guests?: readonly string[],
    gives?: Gives,
): (() => void) | undefined {
    const held = value(context, maintenance);
    return supplied(held) ? held(guests, gives) : undefined;
}

const machineTurns = Symbol('machine turns');

// value: a machine taken for a work of the engine's own: the context that work runs in, whose steps run beside the
// acts on other machines, and what lets the machine go.
export type Turned = { readonly context: Context; readonly release: () => void };

// value: what takes a machine by its id as a person's act on it does, under the name a call that waits for it is told;
// none when the machine or the engine's turn is held.
type Turn = (context: Context, id: string, work: string) => Turned | undefined;

export function withTurns(context: Context, turn: Turn): Context {
    return withValue(context, machineTurns, turn);
}

function turns(held: unknown): held is Turn {
    return typeof held === 'function';
}

export function machineTurn(context: Context, id: string, work: string): Turned | undefined {
    const held = value(context, machineTurns);
    return turns(held) ? held(context, id, work) : undefined;
}

const explicit = Symbol('explicit machine');
export function targeting(context: Context): Context {
    return withValue(context, explicit, true);
}
export function targeted(context: Context): boolean {
    return value(context, explicit) === true;
}
