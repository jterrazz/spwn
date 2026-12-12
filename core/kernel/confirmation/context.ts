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
