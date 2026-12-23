import {
    echoed,
    failed,
    FailureError,
    held,
    needsConfirmation,
    notFound,
    refused,
} from '../failure/failure.ts';
import type { Type } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';
import { fieldsOf, text } from './document.ts';

// value: a failure as it crosses from one process to another, whole: its mode, what it is about, the words of its
// cause, and the failure that cause holds, so that it is told on the other side word for word as it would be here.
// Its keys are in the order Go writes them.
export type Carried = {
    readonly code: string;
    readonly type: Type;
    readonly when: string;
    readonly repair: string;
    readonly subject: string | undefined;
    readonly said: string | undefined;
    readonly holds: Carried | undefined;
    readonly seen?: string | undefined;
};

export function carry(failure: FailureError): Carried {
    const cause = failure.unwrap();
    const holds = cause === undefined ? undefined : held(cause);
    const said = failure.said();
    return {
        code: failure.mode.code,
        type: failure.mode.type,
        when: failure.mode.when,
        repair: failure.repair,
        subject: failure.subject === '' ? undefined : echoed(failure.subject),
        said: said === '' ? undefined : said,
        holds: holds === undefined ? undefined : carry(holds),
        seen: failure.seen === '' ? undefined : failure.seen,
    };
}

// value: the cause of a failure that crossed: its words, and the failure it held.
class SaidError extends Error {
    constructor(words: string, holds: FailureError | undefined) {
        super(words, holds === undefined ? undefined : { cause: holds });
        this.name = 'SaidError';
    }
}

// value: a refusal another program said: its words are kept as it said them, with the name of that program in them.
class Heard extends Mode {
    override readonly repair: string;
    override readonly when: string;

    constructor(carried: Carried) {
        super(carried);
        this.repair = carried.repair;
        this.when = carried.when;
    }
}

export function failureOf(carried: Carried): FailureError {
    const mode = new Heard(carried);
    const holds = carried.holds === undefined ? undefined : failureOf(carried.holds);
    const said = carried.said ?? '';
    return new FailureError(
        mode,
        carried.subject ?? '',
        said === '' ? undefined : new SaidError(said, holds),
        { seen: carried.seen ?? '' },
    );
}

const types: readonly Type[] = [failed, needsConfirmation, notFound, refused];

const names = ['code', 'type', 'when', 'repair', 'subject', 'said', 'holds', 'seen'] as const;

// invariant: a failure that crossed is read as Go reads it into its struct; a type no failure has is refused, so a
// failure is never told with a status its type does not give.
export function carriedOf(raw: string): Carried | undefined {
    if (raw.trim() === 'null') {
        return undefined;
    }
    const fields = fieldsOf(raw, names);
    const type = types.find((one) => one === text(fields.type, 'type'));
    if (type === undefined) {
        throw new TypeError('json: the failure holds no type a failure has');
    }
    const subject = text(fields.subject, 'subject');
    const said = text(fields.said, 'said');
    const seen = text(fields.seen, 'seen');
    return {
        code: text(fields.code, 'code'),
        type,
        when: text(fields.when, 'when'),
        repair: text(fields.repair, 'repair'),
        subject: subject === '' ? undefined : subject,
        said: said === '' ? undefined : said,
        holds: fields.holds === undefined ? undefined : carriedOf(fields.holds),
        seen: seen === '' ? undefined : seen,
    };
}
