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

// value: a read in progress, or why it failed, with how to ask it again when its source offers it.
export type Pending =
    | { readonly kind: 'unread'; readonly said: string; readonly retry?: () => void }
    | { readonly kind: 'waiting'; readonly retry?: () => void };

// value: what one subscription answers: `waiting` before its first answer (the bones of a first launch); `read`, the
// value: value with the instant the engine read it and whether it is `kept`, the last value held while the source
// value: cannot be read, with what its `refresh` became; or `unread`, never read, with the engine's sentence.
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
export function brokenAfter<T>(last: Read<T>, said: string, retry: () => void): Read<T> {
    return last.kind === 'read'
        ? { ...last, kept: true, refresh: { kind: 'unread', retry, said } }
        : { kind: 'unread', said };
}
