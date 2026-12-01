import { kept } from '../secret/screen.ts';
import { failed, FailureError, held } from './failure.ts';
import type { Code, Type } from './failure.ts';

// value: one way a call fails, declared once in its brick's contract: the code a program matches, the sentence a
// person reads, and the repair.
export class Mode {
    readonly code: Code;
    readonly type: Type;
    readonly when: string;
    readonly repair: string;

    constructor(declared: {
        readonly code: Code;
        readonly repair: string;
        readonly type: Type;
        readonly when: string;
    }) {
        this.code = declared.code;
        this.type = declared.type;
        this.when = declared.when;
        this.repair = declared.repair;
    }

    // invariant: the subject of a failure is screened as it is made, so no secret a caller put in it is held.
    of(subject: string): FailureError {
        return new FailureError(this, kept(subject));
    }

    because(subject: string, cause: unknown): FailureError {
        return new FailureError(this, kept(subject), cause);
    }
}

export const unexpected = new Mode({
    code: 'failure.unexpected',
    repair: 'run it again, and report the message above if it fails the same way',
    type: failed,
    when: 'something failed that no declaration names',
});

export function from(error: unknown): FailureError {
    return held(error) ?? unexpected.because('', error);
}
