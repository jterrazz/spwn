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
 * against the name of what the call destroys. A read carries none of them.
 */
export type Word = {
    readonly confirmed?: true;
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
export type Failure = { readonly code: string; readonly subject?: string; readonly when: string };

/**
 * What one asking of a watched call became: the engine's `answer`; its `failure`; or the engine `broke`, `absent`
 * when nobody answers, with where, or `lost` in the middle of the call, with what was said.
 */
export type Told =
    | { readonly answer: unknown; readonly kind: 'answer' }
    | { readonly at: string; readonly kind: 'absent'; readonly said: string }
    | { readonly failure: Failure; readonly kind: 'failure' }
    | { readonly kind: 'lost'; readonly said: string };

/** The clock of a watch: what waits, and what stops a wait. */
export type Timer = {
    readonly after: (ms: number, then: () => void) => () => void;
    readonly now?: () => Date;
};

// value: how long a watch waits before it asks again what it answered.
export const EVERY = 2000;

// value: how long a watch the engine broke on waits before it is opened again: the first time, and on each break
// value: after it, until the engine answers again.
export const FIRST_BREAK = 1000;
export const NEXT_BREAK = 2000;

const SAID = 'the engine wrote a line this desktop cannot read';

/**
 * The acts one window runs, through its engine and its fleet alike: `answered` once the engine answered one, done or
 * refused, and `heard` for what waits on such an answer, with what stops it hearing.
 */
export type Acts = {
    readonly answered: () => void;
    readonly heard: (then: () => void) => () => void;
};

// invariant: every hearer is told each answer, in the order it began hearing, and one that stopped is told nothing.
export function actsOf(): Acts {
    let hearing: (() => void)[] = [];
    return {
        answered: () => {
            for (const then of hearing) {
                then();
            }
        },
        heard: (then) => {
            const one = (): void => {
                then();
            };
            hearing.push(one);
            return () => {
                hearing = hearing.filter((other) => other !== one);
            };
        },
    };
}

/** What a watch asks through: the transport of its calls, the clock it waits on, and the acts its window runs. */
export type Link = { readonly acts?: Acts; readonly timer: Timer; readonly transport: Transport };

// value: what is hung up and stopped before the first call is asked: nothing.
const nothing = (): undefined => undefined;

function failureOf(failure: unknown): Told {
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
    const subject = 'subject' in failure ? failure.subject : undefined;
    return typeof subject === 'string' && subject !== ''
        ? { failure: { code, subject, when }, kind: 'failure' }
        : { failure: { code, when }, kind: 'failure' };
}

function parsed(line: string): Told | undefined {
    try {
        const value: unknown = JSON.parse(line);
        if (typeof value !== 'object' || value === null) {
            return { kind: 'lost', said: SAID };
        }
        if ('failure' in value) {
            return failureOf(value.failure);
        }
        if ('answer' in value) {
            return { answer: value.answer, kind: 'answer' };
        }
        return undefined;
    } catch {
        return { kind: 'lost', said: SAID };
    }
}

// value: what an operation line of the engine holds, `{"operation": …}` (LONG-ACTIONS section 4); none for any other
// value: line, an answer, a failure or a document of a watch among them.
export function operationLine(line: string): undefined | { readonly operation: unknown } {
    try {
        const value: unknown = JSON.parse(line);
        if (
            typeof value !== 'object' ||
            value === null ||
            'answer' in value ||
            'failure' in value ||
            !('operation' in value)
        ) {
            return undefined;
        }
        return { operation: value.operation };
    } catch {
        return undefined;
    }
}

/** A call asked once, as a call that acts is, by `heardOnce`; what it became is what that tells. */
export async function once(
    transport: Transport,
    call: string,
    input: Readonly<Record<string, unknown>>,
    word: Word,
): Promise<Told> {
    return await new Promise((resolve) => {
        heardOnce(transport, { call, input, word }, resolve);
    });
}

/**
 * A call asked once and never again, its outcome told to `told` once: its first answer, its failure, or the engine
 * absent or lost; a call ended before it answered is lost. Each operation line before it is told to `operated`, and
 * never ends the call. What it returns hangs the call up and tells nothing more.
 */
export function heardOnce(
    transport: Transport,
    asked: {
        readonly call: string;
        readonly input: Readonly<Record<string, unknown>>;
        readonly word: Word;
    },
    told: (told: Told) => void,
    operated?: (operation: unknown) => void,
): () => void {
    const { call, input, word } = asked;
    let ended = false;
    let hang: () => void = nothing;
    const end = (said: Told): void => {
        if (!ended) {
            ended = true;
            told(said);
            queueMicrotask(hang);
        }
    };
    hang = transport(
        call,
        input,
        (heard) => {
            if (heard.kind === 'absent' || heard.kind === 'lost') {
                end(heard);
                return;
            }
            if (heard.kind === 'ended') {
                end({ kind: 'lost', said: 'the engine ended the call before it answered' });
                return;
            }
            const operation = operationLine(heard.line);
            if (operation !== undefined) {
                if (!ended) {
                    operated?.(operation.operation);
                }
                return;
            }
            const line = parsed(heard.line);
            if (line !== undefined) {
                end(line);
            }
        },
        word,
    );
    if (ended) {
        hang();
    }
    return () => {
        ended = true;
        hang();
    };
}

/**
 * A call asked again and again while it is watched: each answer, or failure, is told, then the call is asked again
 * after `EVERY`. A call the engine broke on, absent or lost, is told and opened again after `FIRST_BREAK`, and after
 * `NEXT_BREAK` on a break that follows a break with no answer between them; once the engine answered, the next break
 * waits `FIRST_BREAK` again. What it returns stops the watch and hangs up the call in flight.
 */
export function watched(
    { timer, transport }: Link,
    call: string,
    input: Readonly<Record<string, unknown>>,
    told: (told: Told) => void,
): () => void {
    let stopped = false;
    let broken = 0;
    let hang: () => void = nothing;
    let wait: () => void = nothing;
    function again(ms: number): void {
        hang();
        if (!stopped) {
            wait = timer.after(ms, open);
        }
    }
    function broke(said: Told): void {
        broken += 1;
        told(said);
        again(broken === 1 ? FIRST_BREAK : NEXT_BREAK);
    }
    function open(): void {
        let ended = false;
        hang = transport(call, input, (heard) => {
            if (stopped || ended) {
                return;
            }
            if (heard.kind === 'absent' || heard.kind === 'lost') {
                ended = true;
                broke(heard);
                return;
            }
            if (heard.kind === 'ended') {
                ended = true;
                broke({ kind: 'lost', said: 'the engine ended the call before it answered' });
                return;
            }
            const line = parsed(heard.line);
            if (line === undefined) {
                return;
            }
            ended = true;
            if (line.kind === 'lost') {
                broke(line);
                return;
            }
            broken = 0;
            told(line);
            again(EVERY);
        });
    }
    open();
    return () => {
        stopped = true;
        wait();
        hang();
    };
}
