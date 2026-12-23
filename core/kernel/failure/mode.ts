import { typed } from '../program/typed.ts';
import { kept } from '../secret/screen.ts';
import { failed, FailureError, held } from './failure.ts';
import type { Code, Type } from './failure.ts';

// value: one way a call fails, declared once in its brick's contract: the code a program matches, the sentence a
// person reads, and the repair. A command they show is declared as `spwn <command>` and said by the program that is
// running, so it works when copied; `declared` keeps both as they were written, for a document of every build.
export class Mode {
    readonly code: Code;
    readonly type: Type;
    readonly when: string;
    readonly repair: string;
    readonly declared: { readonly repair: string; readonly when: string };

    constructor(declared: {
        readonly code: Code;
        readonly repair: string;
        readonly type: Type;
        readonly when: string;
    }) {
        const { repair, when } = declared instanceof Mode ? declared.declared : declared;
        this.code = declared.code;
        this.type = declared.type;
        this.when = typed(when);
        this.repair = typed(repair);
        this.declared = { repair, when };
    }

    // value: the same refusal in other words, declared as the first were.
    restated(words: { readonly repair?: string; readonly when?: string }): Mode {
        return new Mode({ code: this.code, type: this.type, ...this.declared, ...words });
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
