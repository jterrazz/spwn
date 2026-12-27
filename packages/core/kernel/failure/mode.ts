import { typed } from '../program/typed.ts';
import { kept } from '../secret/screen.ts';
import { failed, FailureError, held } from './failure.ts';
import type { Code, Type } from './failure.ts';

// value: one way a call fails, declared once in its brick's contract: the code a program matches, the sentence a
// person reads, and the repair. A command they show is declared as `spwn <command>` and said by the program that is
// running, so it works when copied; `declared` keeps both as they were written, for a document of every build. Only the
// words declared are filled: a mode made of another keeps its words as they are.
export class Mode {
    readonly code: Code;
    readonly type: Type;
    readonly when: string;
    readonly repair: string;
    readonly declared: { readonly repair: string; readonly when: string };
    // value: what a machine was when it was refused in place of being asked: stopped, or not made yet.
    readonly resting: 'stopped' | 'unmade' | undefined;

    constructor(declared: {
        readonly code: Code;
        readonly repair: string;
        readonly resting?: 'stopped' | 'unmade' | undefined;
        readonly type: Type;
        readonly when: string;
    }) {
        const { code, repair, type, when } = declared;
        const made = declared instanceof Mode;
        this.code = code;
        this.type = type;
        this.resting = declared.resting;
        this.when = made ? when : typed(when);
        this.repair = made ? repair : typed(repair);
        this.declared = made ? declared.declared : { repair, when };
    }

    // invariant: the subject of a failure is screened as it is made, so no secret a caller put in it is held.
    of(subject: string, suggestion?: string): FailureError {
        return new FailureError(
            this,
            kept(subject),
            undefined,
            suggestion === undefined ? {} : { suggestion },
        );
    }

    // invariant: a refusal only a person lifts, by typing a name for the very thing it showed: the mark of that thing
    // goes with it, and no command to copy does.
    asking(subject: string, seen: string): FailureError {
        return new FailureError(this, kept(subject), undefined, { seen });
    }

    because(subject: string, cause: unknown): FailureError {
        return new FailureError(this, kept(subject), cause);
    }
}

// value: what a machine was when the engine refused in place of asking it, as the failure or a reason in it says; none
// when it was asked, or refused for another reason.
export function restingOf(error: unknown): Mode['resting'] {
    for (let at: unknown = error; at instanceof Error;) {
        if (at instanceof FailureError && at.mode.resting !== undefined) {
            return at.mode.resting;
        }
        at = at instanceof FailureError ? at.unwrap() : at.cause;
    }
    return undefined;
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
    repair: 'open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again',
    type: failed,
    when: "the machine's agent answered no command in its time, so nothing was read of it; it is asked again after a wait that grows while it stays silent, and at once once it is started or stopped",
});

export function from(error: unknown): FailureError {
    return held(error) ?? unexpected.because('', error);
}
