// value: a field no engine call serves yet, with why: a page draws it unmeasured (a dash, a gap, or the empty state),
// value: and never from the fixture.
export type Unserved = { readonly unserved: string };

// value: the one reason an engine-shaped source gives for every field it does not serve.
export const UNSERVED: Unserved = { unserved: 'no engine call serves it yet' };

// value: a value a source may serve, or say it does not.
export type Served<T> = T | Unserved;

export function isUnserved(value: unknown): value is Unserved {
    return (
        typeof value === 'object' &&
        value !== null &&
        'unserved' in value &&
        typeof value.unserved === 'string'
    );
}

// value: the value served, or none when the source does not serve it.
export function servedOf<T>(value: Served<T>): T | undefined {
    return isUnserved(value) ? undefined : value;
}

// value: a first read or refresh in progress, or why it failed. A slow read offers its own retry.
export type Attempt = {
    readonly signal: AbortSignal;
    readonly reopen: () => void;
    readonly report?: (read?: Pending) => void;
};
export type Waiting = (heard: (read: Pending | undefined) => void) => () => void;
export type Pending = (
    | { readonly kind: 'unread'; readonly said: string; readonly retry?: () => void }
    | { readonly kind: 'waiting'; readonly retry?: () => void }
) & {
    readonly last?: number;
    readonly call?: string;
    readonly acting?: string;
};

// value: a kept value is the last answer the source could give, dated at that answer.
export type Read<T> =
    | Pending
    | {
          readonly at: number;
          readonly kept: boolean;
          readonly kind: 'read';
          readonly value: T;
          readonly refresh?: Pending;
      };

// value: one read followed: `heard` is told each answer; what it returns stops it.
export type Follow<T> = (heard: (read: Read<T>) => void) => () => void;

// invariant: a broken read keeps its last value, said kept; one never read says why.
export function brokenAfter<T>(last: Read<T>, said: string): Read<T> {
    return last.kind === 'read' ? { ...last, kept: true } : { kind: 'unread', said };
}
