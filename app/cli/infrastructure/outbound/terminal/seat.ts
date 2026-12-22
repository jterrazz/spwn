import type { terminal } from '@spwn/core/engine/system';
import type { Input } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Editor, Seat } from '../../../application/gateway/terminal.ts';

// value: what a shell reads in a word beyond the word: a quote, an escape, a variable, a command run inside it, a
// pattern, a redirection, a pipe, a list, a group, a comment, a home's tilde, a history's mark or a new line.
const shellish = /[\n\r`$\\'"|&;<>()*?[\]{}~#!]/u;

// invariant: an editor is run with no shell, its name split into words at its spaces and tabs as the oracle's `sh -c`
// split a plain one; a name a shell would read otherwise is refused, and so is one whose program is not named by its
// path from the root, since no PATH is searched for it here (plan amendment 112, the SMOKE-FIX re-check's finding 8). One already
// split is a path found for a name and the words after it, which may hold a space.
export function editorOf(
    editor: Editor,
    file: string,
): { readonly args: readonly string[]; readonly program: string } {
    const split = typeof editor !== 'string';
    if (shellish.test(split ? editor.slice(1).join(' ') : editor)) {
        throw new Error(
            `the editor ${JSON.stringify(editor)} holds words a shell reads, and Spwn runs it with no shell: name it by its path and plain words`,
        );
    }
    const [program, ...words] = split
        ? editor
        : editor.split(/[ \t]+/u).filter((word) => word !== '');
    if (program?.startsWith('/') !== true) {
        throw new Error(
            `the editor ${JSON.stringify(editor)} is not named by its path from the root, and Spwn searches no PATH for it here: only a plain name in your preferences is looked for`,
        );
    }
    return { args: [...words, file], program };
}

// invariant: a person sits at this terminal when its three streams, input, output and errors, are each a terminal.
export function seated(answers: readonly object[]): boolean {
    return answers.length === 3 && answers.every((one) => 'value' in one && one.value === true);
}

// invariant: a program run at this terminal is handed the owner's home, the kind of his terminal and his language, as
// each is set, and no other variable (K-01, plan amendment 112, the SMOKE-FIX re-check's findings 5 and 6).
export function handed(
    home: string | undefined,
    terminal: Readonly<Partial<Record<'LANG' | 'TERM', string>>>,
): readonly string[] {
    return [
        ...(home === undefined ? [] : [`HOME=${home}`]),
        ...(terminal.TERM === undefined ? [] : [`TERM=${terminal.TERM}`]),
        ...(terminal.LANG === undefined ? [] : [`LANG=${terminal.LANG}`]),
    ];
}

type Standard = { readonly read: () => Promise<Uint8Array | undefined> };

// value: one line typed at this terminal, read from the standard input, taken at the first question, up to its end of
// line, or all of it when the input ends first.
export function lined(take: () => Standard): () => Promise<string> {
    let standard: Standard | undefined;
    return async () => {
        standard ??= take();
        const decoder = new TextDecoder();
        let read = '';
        for (;;) {
            const bytes = await standard.read();
            if (bytes === undefined) {
                return read;
            }
            read += decoder.decode(bytes, { stream: true });
            const end = read.indexOf('\n');
            if (end !== -1) {
                return read.slice(0, end);
            }
        }
    };
}

// value: the seat of the person at this terminal: whether one is there, read once as the command line starts, its
// standard input, read as a person types it, its stream of refusals, where a question is asked, and the door a program
// is run at the terminal through, with the environment it is handed.
export class Terminal implements Seat {
    readonly #door: ReturnType<typeof terminal>;
    readonly #env: readonly string[];
    readonly #err: { readonly write: (text: string) => void };
    readonly #here: boolean;
    readonly #in: () => Promise<string>;

    constructor(seat: {
        readonly door: ReturnType<typeof terminal>;
        readonly env: readonly string[];
        readonly err: { readonly write: (text: string) => void };
        readonly here: boolean;
        readonly line: () => Promise<string>;
    }) {
        this.#door = seat.door;
        this.#env = seat.env;
        this.#err = seat.err;
        this.#here = seat.here;
        this.#in = seat.line;
    }

    here(): boolean {
        return this.#here;
    }

    // invariant: a question is the help of the input, then its name, on the stream of refusals; its answer is the line
    // typed, its spaces cut. Interrupted, it waits for no line and answers none.
    async ask(context: Context, input: Pick<Input, 'help' | 'name'>, about = ''): Promise<string> {
        const { signal } = context;
        const { promise, resolve } = Promise.withResolvers<string>();
        const interrupted = (): void => {
            resolve('');
        };
        const said = about === '' ? '' : `${about}\n`;
        signal.addEventListener('abort', interrupted, { once: true });
        this.#err.write(`${said}${input.help}\n${input.name}: `);
        try {
            const typed = await Promise.race([this.#in(), promise]);
            return signal.aborted ? '' : typed.trim();
        } finally {
            signal.removeEventListener('abort', interrupted);
        }
    }

    // invariant: the editor is run with no shell, as `editorOf` reads it, at this terminal; Spwn writes nothing of it.
    async edit(context: Context, editor: Editor, file: string): Promise<number> {
        return await this.#door.attend(context, { ...editorOf(editor, file), env: this.#env });
    }

    // invariant: a session is the program run by its path and its words, never through a shell, exiting as it does.
    async session(context: Context, program: string, args: readonly string[]): Promise<number> {
        return await this.#door.attend(context, { args, env: this.#env, program });
    }

    tell(sentence: string): void {
        this.#err.write(`${sentence}\n`);
    }
}
