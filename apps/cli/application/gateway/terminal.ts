import type { Input } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Mode } from '@spwn/core/kernel/failure/mode';

// value: an editor as a file names it, one text of plain words, or its path and its words, each apart.
export type Editor = readonly string[] | string;

// value: the editor that opens, and what is said of it first: the path a name was just found at, the one named that is
// no longer there, or the file to name one in while none is.
export type Opening = {
    readonly editor: Editor;
    readonly found?: string;
    readonly gone?: string;
    readonly unset?: string;
};

// value: what is asked of a person: the input they type, and whether their answer lets a command do what it says.
export type Asked = Pick<Input, 'help' | 'name'> & { readonly confirms?: true };

// value: the person at this terminal, when one is there: whether one is, the input they type when asked, after what it
// is about, nothing once interrupted, the editor run on a file, its words split or not, and the program run with its
// words, each at this terminal and ending with its status, and a sentence told beside the answers. Every program is run
// from its words alone, never through a shell.
export type Seat = {
    readonly ask: (context: Context, input: Asked, about?: string) => Promise<string>;
    readonly edit: (context: Context, editor: Editor, file: string) => Promise<number>;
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
// chosen; that the machine it chose was renamed; that the one it chooses could not be checked; that it has no name to
// keep one by; the page a step waits for a person at, and the code it takes; what there is to say of the editor that opens, and of the file it saved; or that a program the folder
// names is not run.
export type Header = {
    readonly editing: (opening: Opening) => void;
    readonly renamed: (before: string, machine: string) => void;
    readonly saved: (
        file: string,
        how: { readonly emptied: boolean; readonly failed: boolean },
    ) => void;
    readonly shown: (address: string, code: string) => void;
    readonly step: (name: string, began: Date) => void;
    readonly strayed: (key: string) => void;
    readonly unchecked: (machine: string) => void;
    readonly unnamed: () => void;
    readonly working: (machine: string, since: Date) => void;
};

// value: the refusal of a read whose work goes on without it, which is asked again while a person waits, and the one
// line that says so at the terminal, each time in place of the last; empty, the line is taken away. `ticking` tells each
// second that passes, counted from one, until what it answers is called.
export type Waiting = {
    readonly ticking?: (tick: (seconds: number) => void) => () => void;
    readonly on: Mode;
    readonly says: (line: string) => void;
};
