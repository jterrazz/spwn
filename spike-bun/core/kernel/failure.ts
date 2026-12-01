export type FailureType = 'failed' | 'needs-confirmation' | 'not-found' | 'refused';

// value: one way a call fails, declared once in its brick's contract: the code a program matches, the sentence a
// person reads, and the repair.
export type Mode = {
    readonly code: string;
    readonly repair: string;
    readonly type: FailureType;
    readonly when: string;
};

// invariant: the exit code is computed from the type, once, here.
export function exitOf(type: FailureType): 1 | 2 {
    return type === 'failed' ? 1 : 2;
}

export class Failure extends Error {
    readonly mode: Mode;
    readonly subject: string;
    readonly held: unknown;

    constructor(mode: Mode, subject: string, held?: unknown) {
        super(mode.code);
        this.mode = mode;
        this.subject = subject;
        this.held = held;
    }

    said(): string {
        if (this.held === undefined) {
            return '';
        }
        return this.held instanceof Error ? this.held.message : String(this.held);
    }

    told(): string {
        let text = this.mode.code;
        if (this.subject !== '') {
            text += `: ${this.subject}`;
        }
        if (this.held !== undefined) {
            text += `: ${this.held instanceof Failure ? this.held.told() : this.said()}`;
        }
        return text;
    }
}

export function of(mode: Mode, subject: string): Failure {
    return new Failure(mode, subject);
}

export function because(mode: Mode, subject: string, cause: unknown): Failure {
    return new Failure(mode, subject, cause);
}

export const Unexpected: Mode = {
    code: 'failure.unexpected',
    repair: 'run it again, and report the message above if it fails the same way',
    type: 'failed',
    when: 'something failed that no declaration names',
};

export function from(raised: unknown): Failure {
    return raised instanceof Failure ? raised : because(Unexpected, '', raised);
}
