import type { Confirmed } from '../../../application/gateway/engine.ts';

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
 * How an act is asked beyond its input: what the owner answered in the sheet, which the engine judges, and the thing
 * its button was made on, whose input the engine knows. A read is asked with neither.
 */
export type Form = { readonly confirmed: Confirmed; readonly target?: string };

/**
 * How a call is asked: by its name and its input, and the form of an act, each line told as it comes; what it
 * returns hangs the call up.
 */
export type Transport = (
    call: string,
    input: Readonly<Record<string, unknown>>,
    heard: (heard: Heard) => void,
    form?: Form,
) => () => void;

/** A failure of the engine, as it crosses the wire: its code, its sentence, and what to do, when it says it. */
export type Failure = { readonly code: string; readonly repair?: string; readonly when: string };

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
};

// value: how long a watch waits before it asks again what it answered.
export const EVERY = 2000;

// value: how long a watch the engine broke on waits before it is opened again: the first time, and on each break
// value: after it, until the engine answers again.
export const FIRST_BREAK = 1000;
export const NEXT_BREAK = 2000;

const SAID = 'the engine wrote a line this desktop cannot read';

/** What a watch asks through: the transport of its calls and the clock it waits on. */
export type Link = { readonly timer: Timer; readonly transport: Transport };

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
    const repair = 'repair' in failure ? failure.repair : undefined;
    if (typeof code !== 'string' || typeof when !== 'string') {
        return { kind: 'lost', said: SAID };
    }
    return {
        failure: { code, when, ...(typeof repair === 'string' && repair !== '' ? { repair } : {}) },
        kind: 'failure',
    };
}

/** One line of the engine as the desktop reads it: its answer or its failure, nothing for a document of a watch. */
export function parsed(line: string): Told | undefined {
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
