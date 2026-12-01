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

export function withValue(context: Context, key: symbol, value: unknown): Context {
    return { signal: context.signal, values: new Map([...context.values, [key, value]]) };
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
