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
    of(subject: string, suggestion?: string): FailureError {
        return new FailureError(this, kept(subject), undefined, suggestion);
    }

    because(subject: string, cause: unknown): FailureError {
        return new FailureError(this, kept(subject), cause);
    }
}

// invariant: a call may need its own instructions for a declared failure. Its code and exit stay fixed.
export function explained(
    mode: Mode,
    subject: string,
    words: { readonly repair: string; readonly when?: string },
): FailureError {
    const wording = {
        code: mode.code,
        repair: words.repair,
        type: mode.type,
        when: words.when ?? mode.when,
    };
    return new Mode(wording).of(subject);
}

export const unexpected = new Mode({
    code: 'failure.unexpected',
    repair: 'run it again, and report the message above if it fails the same way',
    type: failed,
    when: 'something failed that no declaration names',
});

// invariant: one failure, whatever brick finds it: a machine whose agent answers no command, said with the plain words
// of since when as its subject, so whoever lists what could not be read says them as they are.
export const silent = new Mode({
    code: 'failure.silent',
    repair: 'open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `machines exec` reaches it, then run it again',
    type: failed,
    when: "the machine's agent answered no command in its time, so nothing was read of it; it is asked again after a wait that grows while it stays silent, and at once once it is started or stopped",
});

export function from(error: unknown): FailureError {
    return held(error) ?? unexpected.because('', error);
}
