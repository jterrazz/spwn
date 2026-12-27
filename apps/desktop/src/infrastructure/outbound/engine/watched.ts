import type { Picture } from '../../../application/gateway/shell.ts';
import type { Line } from './deadline.ts';
import type { Meetings } from './met.ts';
import type { Waits } from './transport.ts';
import type { Visibility } from './visible.ts';

/**
 * What the process of the desktop tells of one call asked of the engine of this tree: a `line` the engine wrote, as
 * it wrote it; `absent`, nobody answers at its socket; `lost`, the engine stopped answering in the middle of the call;
 * `ended`, the call said its last line.
 */
export type Heard =
    | { readonly at: string; readonly kind: 'absent'; readonly said: string }
    | { readonly kind: 'ended' }
    | { readonly kind: 'line'; readonly line: string }
    | { readonly kind: 'lost'; readonly said: string };

/**
 * What a call that acts carries beside its input, as the engine reads it: the `target` it is made on, named once and
 * placed by the engine in its input; the yes, `confirmed`; or the name `typed` to give the word, which the engine holds
 * against the name of what the call destroys. When the owner was shown another name than the target, `shown` is that
 * name: the process holds the text typed against it and gives the engine the target. `seen` is the engine's mark of
 * what the question showed, which goes back with the name typed. A read carries none of them.
 * A plan is asked with `planned` alone: the engine answers what the call would do and does none of it.
 */
export type Word = {
    readonly confirmed?: true;
    readonly planned?: true;
    readonly seen?: string;
    readonly shown?: string;
    readonly target?: string;
    readonly typed?: string;
};

/**
 * How a call is asked: by its name, its input and, for a call that acts, its word, each line told as it comes; what it
 * returns hangs the call up.
 */
export type Transport = (
    call: string,
    input: Readonly<Record<string, unknown>>,
    heard: (heard: Heard) => void,
    word?: Word,
) => () => void;

/** A failure of the engine, as it crosses the wire: its code, its sentence, and what it is about when it says. */
export type Failure = {
    readonly holds?: Failure;
    readonly said?: string;
    readonly code: string;
    readonly repair?: string;
    readonly refused?: boolean;
    readonly seen?: string;
    readonly subject?: string;
    readonly when: string;
};

/**
 * What one asking of a watched call became: the engine's `answer`; its `failure`; or the engine `broke`, `absent`
 * when nobody answers, with where, or `lost` in the middle of the call, with what was said.
 */
export type Told =
    | { readonly answer: unknown; readonly each?: true; readonly kind: 'answer' }
    | { readonly at: string; readonly kind: 'absent'; readonly said: string }
    | { readonly cut?: true; readonly kind: 'lost'; readonly said: string }
    // value: `cut` when the engine ended the line itself: it is gone, as one nobody answers for.
    | { readonly failure: Failure; readonly kind: 'failure' };

/** The clock of a watch: what waits, and what stops a wait. */
export type Timer = {
    readonly after: (ms: number, then: () => void) => () => void;
    readonly now?: () => Date;
};

// value: the first wait after a break; each break after it doubles the wait, up to `AWAY_BREAK` for an absent engine and
// value: `LONG_BREAK` for one that answers badly.
const FIRST_BREAK = 1000;
const AWAY_BREAK = 4000;
const LONG_BREAK = 60_000;

// invariant: an engine that fails may run a program per try, so only the search for an absent one stays quick.
// invariant: the two are counted apart, so the first failure after a long outage is tried again soon, and an engine that
// invariant: fails between absences still waits longer each time.
export function breaking(first = 0) {
    let away = first;
    let failed = first;
    return {
        after: (absent: boolean): number => {
            if (absent) {
                away += 1;
                return Math.min(AWAY_BREAK, FIRST_BREAK * 2 ** (away - 1));
            }
            failed += 1;
            return Math.min(LONG_BREAK, FIRST_BREAK * 2 ** (failed - 1));
        },
        clear: (): void => {
            away = first;
            failed = first;
        },
    };
}

const SAID = 'the engine wrote a line this desktop cannot read';

/**
 * The acts one window runs, through its engine and its fleet alike: `answered` once the engine answered one, done or
 * refused, by its name, and `heard` for what waits on such an answer, with what stops it hearing.
 */
export type Acts = {
    readonly answered: (name?: string) => void;
    readonly heard: (then: (name?: string) => void) => () => void;
};

// invariant: every hearer is told each answer, in the order it began hearing, and one that stopped is told nothing.
export function actsOf(): Acts {
    let hearing: ((name?: string) => void)[] = [];
    return {
        answered: (name) => {
            for (const then of hearing) {
                then(name);
            }
        },
        heard: (then) => {
            const one = (name?: string): void => {
                then(name);
            };
            hearing.push(one);
            return () => {
                hearing = hearing.filter((other) => other !== one);
            };
        },
    };
}

/** What a watch asks through: the line of its calls, the clock it waits on, and the acts its window runs. */
/** The colour of each machine by its id, as the window keeps it between two openings. */
export type Colours = {
    readonly keep: (colours: Readonly<Record<string, string>>) => void;
    readonly kept: () => Readonly<Record<string, string>>;
};

export type Link = {
    readonly colours?: Colours;
    readonly picture?: Picture;
    readonly waits?: Waits;
    readonly visibility?: Visibility;
    readonly acts?: Acts;
    readonly meets?: Meetings;
    readonly timer: Timer;
    readonly transport: Line;
};

function provided(value: unknown): value is string {
    return typeof value === 'string' && value.trim() !== '';
}

function refusedIn(failure: unknown): boolean {
    let at = failure;
    for (let depth = 0; depth < 8 && typeof at === 'object' && at !== null; depth += 1) {
        if ('type' in at && at.type === 'refused') {
            return true;
        }
        at = 'holds' in at ? at.holds : undefined;
    }
    return false;
}

export function failureOf(failure: unknown, depth = 0): Told {
    if (
        typeof failure !== 'object' ||
        failure === null ||
        !('code' in failure) ||
        !('when' in failure)
    ) {
        return { kind: 'lost', said: SAID };
    }
    const { code, when } = failure;
    if (typeof code !== 'string' || typeof when !== 'string') {
        return { kind: 'lost', said: SAID };
    }
    return details({ code, when }, failure, depth);
}

function details({ code, when }: Failure, failure: object, depth: number): Told {
    const held = depth < 8 ? failureOf(Reflect.get(failure, 'holds'), depth + 1) : undefined;
    const said = 'said' in failure ? failure.said : undefined;
    const seen = 'seen' in failure ? failure.seen : undefined;
    const subject = 'subject' in failure ? failure.subject : undefined;
    const repair = 'repair' in failure ? failure.repair : undefined;
    return {
        failure: {
            code,
            when,
            refused: refusedIn(failure),
            ...(held?.kind === 'failure' ? { holds: held.failure } : {}),
            ...(provided(said) ? { said } : {}),
            ...(provided(seen) ? { seen } : {}),
            ...(provided(subject) ? { subject } : {}),
            ...(provided(repair) ? { repair } : {}),
        },
        kind: 'failure',
    };
}

export function parsed(
    heard: Heard,
    stream?: boolean,
    operated?: (value: unknown) => void,
): Told | undefined {
    if (heard.kind !== 'line') {
        return heard.kind === 'ended'
            ? { cut: true, kind: 'lost', said: 'the engine ended the call before it answered' }
            : heard;
    }
    let value: unknown;
    try {
        value = JSON.parse(heard.line);
    } catch {
        return { kind: 'lost', said: SAID };
    }
    if (typeof value !== 'object' || value === null) {
        return { kind: 'lost', said: SAID };
    }
    if ('failure' in value) {
        return failureOf(value.failure);
    }
    if ('answer' in value) {
        return { answer: value.answer, kind: 'answer' };
    }
    if (stream === true && 'each' in value) {
        return { answer: value.each, kind: 'answer', each: true };
    }
    if ('operation' in value) {
        operated?.(value.operation);
    }
    return undefined;
}
