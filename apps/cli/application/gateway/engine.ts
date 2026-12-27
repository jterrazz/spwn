import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { FailureError } from '@spwn/core/kernel/failure/failure';

// value: one answer the engine gave a command: the document a call answered, under the name of that call; or the
// words of the machinery, the help of a command or the list of every command, which no call answers. `machine` is the
// machine the command line named for it, by `--on` or by `use`, none for This Mac. `undone` is the failure the call ends
// with, once it is answered whole, for the machines of a call for several that were not done.
export type Answer = {
    readonly call: string;
    readonly document: unknown;
    readonly machine?: string;
    readonly undone?: FailureError;
    readonly words: string;
};

// value: what the engine answers when it is not there to answer: the program is closed.
export const closed = new Error('closed');

// value: the engine, as the command line asks it: the words typed, each answer handed back as it comes, a watch once
// per change, then the failure the call refused with, or `closed`.
export type Engine = {
    readonly ask: (
        context: Context,
        words: readonly string[],
        each: (answer: Answer) => void,
    ) => Promise<void>;
};

// value: why the last start of the engine was refused: the sentence that says it, screened by who prints it, its repair,
// and the words that lead to it.
export type Last = { readonly leads: string; readonly repair: string; readonly says: string };

// value: a start of the desktop app this computer cannot ask for, and what to do about it.
export class UnopenedError extends Error {
    readonly repair: string;

    constructor(says: string, repair: string) {
        super(says);
        this.name = 'UnopenedError';
        this.repair = repair;
    }
}

// value: the desktop app, which `open` asks to start, open or not; the app starts the engine. What refused its start
// is thrown.
export type Desktop = { readonly open: (context: Context, background: boolean) => Promise<void> };
