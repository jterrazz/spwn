import type { Input } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Mode } from '@spwn/core/kernel/failure/mode';

// value: the person at this terminal, when one is there: whether one is, the input they type when asked, after what it is about, the editor
// run on a file and the program run with its words, each at this terminal and ending with its status, and a sentence told
// beside the answers. Every program
// is run from its words alone, never through a shell.
export type Seat = {
    readonly ask: (input: Input, about?: string) => Promise<string>;
    readonly edit: (context: Context, editor: string, file: string) => Promise<number>;
    readonly here: () => boolean;
    readonly session: (
        context: Context,
        program: string,
        args: readonly string[],
    ) => Promise<number>;
    readonly tell: (sentence: string) => void;
};

// value: one command a person may type, by its words, and the flags it takes, as Tab completes them.
export type Typed = { readonly flags: readonly string[]; readonly words: string };

// value: the scripts `completion` prints, by the name of their shell; none for a shell with no script.
export type Shells = { readonly script: (shell: string) => string | undefined };

// value: a refusal a question answers: the call, the way it refused, and the input whose answer is asked.
export type Question = { readonly call: string; readonly input: string; readonly refused: Mode };

// value: what is said before the answer of a command `use` redirected: the machine it runs on, and the hour it was
// chosen; that the machine it chose was renamed; or that the one it chooses could not be checked.
export type Header = {
    readonly renamed: (before: string, machine: string) => void;
    readonly unchecked: (machine: string) => void;
    readonly working: (machine: string, since: Date) => void;
};

// value: the refusal of a read whose work goes on without it, which is asked again while a person waits, and the one
// line that says so at the terminal, each time in place of the last; empty, the line is taken away.
export type Waiting = { readonly on: Mode; readonly says: (line: string) => void };
