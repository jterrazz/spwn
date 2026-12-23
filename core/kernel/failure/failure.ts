import { typed } from '../program/typed.ts';
import { kept } from '../secret/screen.ts';
import type { Mode } from './mode.ts';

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
    return type === refused || type === notFound || type === needsConfirmation
        ? exitUsage
        : exitFailure;
}

export type Code = string;

function words(cause: unknown): string {
    return cause instanceof Error ? cause.message : String(cause);
}

// value: the most characters of its subject a failure echoes, in its sentence and in what crosses to another program:
// past the longest sentence a brick writes around the names it echoes, a plugin's refusal of a file's place running
// to some 500, far short of a name of a megabyte.
export const echo = 4096;

// invariant: the subject a failure echoes is told cut to `echo` characters, on a whole character, with an ellipsis
// after, so a name of a megabyte never makes a refusal of a megabyte.
function echoEnd(value: string): number {
    let cut = 0;
    let count = 0;
    for (const point of value) {
        if (count === echo) {
            return cut;
        }
        cut += point.length;
        count += 1;
    }
    return cut;
}

export function fitsEcho(value: string): boolean {
    return echoEnd(value) === value.length;
}

export function echoed(value: string): string {
    const cut = echoEnd(value);
    return cut === value.length ? value : `${value.slice(0, cut)}…`;
}

// invariant: every word of a failure crosses a contract screened: its subject, held screened, and the words of its
// cause, which a tool or another program wrote, read through `kept`. The cause is kept as it was, so a caller still
// matches what it holds, but behind `unwrap` alone: never on JavaScript's own `cause`, which every inspector, and so
// `console.error` and the log of an uncaught error, prints whole. Go names it `failure.Error`; here it is
// `FailureError`, since `Error` would hide JavaScript's own in every module that imports it.
export class FailureError extends Error {
    readonly mode: Mode;
    readonly subject: string;
    readonly repair: string;
    // value: the mark of what the refusal asks a person about, which goes back with the name typed; empty when it asks
    // nothing.
    readonly seen: string;
    readonly #cause: unknown;
    readonly #suggestion: string | undefined;

    constructor(
        mode: Mode,
        subject: string,
        cause?: unknown,
        more: { readonly seen?: string; readonly suggestion?: string } = {},
    ) {
        const { seen = '', suggestion } = more;
        const said = cause === undefined ? '' : `: ${kept(words(cause))}`;
        super(`${mode.code}${subject === '' ? '' : `: ${kept(echoed(subject))}`}${said}`);
        this.name = 'FailureError';
        this.mode = mode;
        this.subject = kept(subject);
        this.seen = seen;
        this.repair =
            suggestion === undefined
                ? mode.repair
                : `try ${typed(kept(suggestion))}, or ${mode.repair}`;
        this.#cause = cause;
        this.#suggestion = suggestion;
    }

    // value: the same failure about more, said after its own subject: what it left undone. All else it holds is kept, the
    // mark of its question too, so it can still be answered.
    adding(more: string): FailureError {
        const subject = [this.subject, more].filter((said) => said !== '').join('; ');
        const own = this.#suggestion === undefined ? {} : { suggestion: this.#suggestion };
        return new FailureError(this.mode, subject, this.#cause, { ...own, seen: this.seen });
    }

    error(): string {
        return this.message;
    }

    said(): string {
        return this.#cause === undefined ? '' : kept(words(this.#cause));
    }

    unwrap(): unknown {
        return this.#cause;
    }
}

// value: the first declared failure along a chain of causes, as Go's `errors.As` finds it: a failure's cause behind
// `unwrap`, any other error's on its `cause`.
export function held(error: unknown): FailureError | undefined {
    for (let at: unknown = error; at instanceof Error;) {
        if (at instanceof FailureError) {
            return at;
        }
        at = at.cause;
    }
    return undefined;
}
