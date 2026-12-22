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

const transcript = Symbol('manager output');
const limit = 16_384;

class Transcript {
    readonly call: string | undefined;
    target?: null | string;
    text = '';

    constructor(call: string | undefined) {
        this.call = call;
    }
}

export function recording(context: Context, call?: string): Context {
    return withValue(context, transcript, new Transcript(call));
}

// invariant: only the journaled act may name its target. Conflicting names leave it permanently absent.
export function recordTarget(context: Context, call: string, name: string): void {
    const held = value(context, transcript);
    if (held instanceof Transcript && held.call === call) {
        held.target = held.target === undefined || held.target === name ? name : null;
    }
}

export function recordedTarget(context: Context): string | undefined {
    const held = value(context, transcript);
    return held instanceof Transcript ? (held.target ?? undefined) : undefined;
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
    return held instanceof Transcript ? held.text : '';
}

const maintenance = Symbol('maintenance');

type Acquire = () => (() => void) | undefined;

export function withMaintenance(context: Context, acquire: Acquire): Context {
    return withValue(context, maintenance, acquire);
}

function supplied(held: unknown): held is Acquire {
    return typeof held === 'function';
}

export function exclusiveMaintenance(context: Context): (() => void) | undefined {
    const held = value(context, maintenance);
    return supplied(held) ? held() : undefined;
}

const explicit = Symbol('explicit machine');
export function targeting(context: Context): Context {
    return withValue(context, explicit, true);
}
export function targeted(context: Context): boolean {
    return value(context, explicit) === true;
}

const answers = Symbol('the commands a call runs on machines');

// value: how far a call is with the commands it runs on each machine: how many each answered, and the programs it has not
// answered yet.
class Answers {
    readonly #of = new Map<string, { count: number; readonly waited: string[] }>();

    async waited<T>(machine: string, program: string, ran: Promise<T>): Promise<T> {
        const at = this.#of.get(machine) ?? { count: 0, waited: [] };
        this.#of.set(machine, at);
        at.waited.push(program);
        try {
            return await ran;
        } finally {
            at.waited.splice(at.waited.indexOf(program), 1);
            at.count += 1;
        }
    }

    said(): string {
        const [first] = [...this.#of].filter(([, at]) => at.waited.length > 0);
        if (first === undefined) {
            return '';
        }
        const [machine, { count, waited }] = first;
        return `${machine} had answered ${String(count)} command${count === 1 ? '' : 's'}, and not \`${waited[0] ?? ''}\` yet`;
    }
}

// value: a context whose commands on machines are counted, and the sentence that says which one it still waits for, empty
// when it waits for none.
export function counting(context: Context): readonly [Context, () => string] {
    const kept = new Answers();
    return [withValue(context, answers, kept), () => kept.said()];
}

// invariant: a command is counted by its program alone, never by its words, which may hold what is the owner's.
export async function counted<T>(
    context: Context,
    machine: string,
    command: readonly string[],
    run: (context: Context, machine: string, command: readonly string[]) => Promise<T>,
): Promise<T> {
    const kept = value(context, answers);
    const ran = run(context, machine, command);
    return kept instanceof Answers
        ? await kept.waited(machine, command[0]?.split('/').at(-1) ?? '', ran)
        : await ran;
}
