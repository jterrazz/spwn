import { kept } from '../secret/screen.ts';

export type Type = 'failed' | 'needs-confirmation' | 'not-found' | 'refused';

export const refused: Type = 'refused';
export const notFound: Type = 'not-found';
export const needsConfirmation: Type = 'needs-confirmation';
export const failed: Type = 'failed';

export type Exit = 0 | 1 | 2;

export const exitOK: Exit = 0;
export const exitFailure: Exit = 1;
export const exitUsage: Exit = 2;

// invariant: the exit code is computed from the type, once, here.
export function exit(type: Type): Exit {
    return type === refused || type === notFound || type === needsConfirmation ? exitUsage : exitFailure;
}

export type Code = string;

// value: the words a cause says, as its own error says them.
function words(cause: unknown): string {
    return cause instanceof globalThis.Error ? cause.message : String(cause);
}

// invariant: every word of a failure crosses a contract screened: its subject, and the words of its cause, which a
// tool or another program wrote, read through `kept`. The cause is kept as it was, so a caller still matches what it
// holds.
export class Error extends globalThis.Error {
    readonly mode: Mode;
    readonly subject: string;

    constructor(mode: Mode, subject: string, cause?: unknown) {
        const said = cause === undefined ? '' : kept(words(cause));
        super(`${mode.code}${subject === '' ? '' : `: ${kept(subject)}`}${cause === undefined ? '' : `: ${said}`}`, {
            cause,
        });
        this.name = 'FailureError';
        this.mode = mode;
        this.subject = subject;
    }

    error(): string {
        return this.message;
    }

    said(): string {
        return this.cause === undefined ? '' : kept(words(this.cause));
    }

    unwrap(): unknown {
        return this.cause;
    }
}

// value: one way a call fails, declared once in its brick's contract: the code a program matches, the sentence a
// person reads, and the repair.
export class Mode {
    readonly code: Code;
    readonly type: Type;
    readonly when: string;
    readonly repair: string;

    constructor(declared: { readonly code: Code; readonly repair: string; readonly type: Type; readonly when: string }) {
        this.code = declared.code;
        this.type = declared.type;
        this.when = declared.when;
        this.repair = declared.repair;
    }

    // invariant: the subject of a failure is screened as it is made, so no secret shape a caller put in it is ever held
    // in a failure; its code, its sentence and its repair are declared, and never hold one.
    of(subject: string): Error {
        return new Error(this, kept(subject));
    }

    because(subject: string, cause: unknown): Error {
        return new Error(this, kept(subject), cause);
    }
}

export const unexpected = new Mode({
    code: 'failure.unexpected',
    repair: 'run it again, and report the message above if it fails the same way',
    type: failed,
    when: 'something failed that no declaration names',
});

// value: the first declared failure along a chain of causes, as Go's `errors.As` finds it.
export function held(error: unknown): Error | undefined {
    for (let at: unknown = error; at instanceof globalThis.Error; at = at.cause) {
        if (at instanceof Error) {
            return at;
        }
    }
    return undefined;
}

export function from(error: unknown): Error {
    return held(error) ?? unexpected.because('', error);
}
