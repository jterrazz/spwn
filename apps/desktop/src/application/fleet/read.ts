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
// value: who draws the wait for a list of software itself, in place of the notice every read shares.
export type Hearing = { readonly coming?: (says: string) => void };
export type Attempt = Hearing & {
    readonly signal: AbortSignal;
    readonly reopen: () => void;
    readonly report?: (read?: Pending) => void;
};
// value: the shared notice of the reads that wait, but those of the calls the window already draws a notice for.
export type Waiting = (
    heard: (read: Pending | undefined) => void,
    except?: readonly string[],
) => () => void;
export type Pending = (
    | {
          readonly kind: 'unread';
          // value: the engine knows no such call: it is of another version than the window.
          readonly older?: true;
          // value: the machine it was asked of has nothing to say, not being one the extension is for, or being stopped:
          // value: that is no failure, and asking again answers the same.
          readonly elsewhere?: true;
          readonly said: string;
          readonly retry?: () => void;
      }
    | { readonly kind: 'waiting'; readonly retry?: () => void }
) & {
    readonly last?: number;
    readonly call?: string;
    readonly acting?: string | undefined;
    // value: the act only takes its time, and asks nothing of anyone: the top bar says it, never the page.
    readonly calm?: true | undefined;
    readonly leave?: (() => void) | undefined;
};

// value: a kept value is the last answer the source could give, dated at that answer. `own`: it was true until an act of
// value: this window, and is only read again after it.
export type Read<T> =
    | Pending
    | {
          readonly at: number;
          readonly kept: boolean;
          readonly kind: 'read';
          readonly own?: true;
          readonly value: T;
          readonly refresh?: Pending;
      };

// value: what a read says when this engine knows no call for it.
export const OLDER_SAID = 'This is another version of Spwn. Update it to see this.';

// value: what a read says of an extension that is not for its machine.
export const ELSEWHERE_SAID = 'It is not for this machine.';

// value: what a read of a stopped machine says, wherever it is drawn in place of the figures.
export const STOPPED_SAID = 'This machine is stopped. Start it to see what it holds.';

// value: what an act that read again first says when that read failed, and what came of the act.
export const unreadAgain = (what: string, became: string): string =>
    `The ${what} could not be read again. Nothing ${became}.`;

// invariant: an engine is said older only when it does not know the call, never when a read failed or has not come.
export const isElsewhere = (read: Read<unknown>): boolean =>
    read.kind === 'unread' && read.elsewhere === true;
export const isOlder = (read: Read<unknown>): boolean =>
    read.kind === 'unread' && read.older === true;

// value: one read followed: `heard` is told each answer; what it returns stops it. `again`, a person asks for it now: an
// value: answer held is told as kept, and the next one is read since.
export type Follow<T> = (heard: (read: Read<T>) => void, again?: boolean) => () => void;
