import { noEditor } from '@spwn/core/engine/engine/contract/preferences';
import type { createSystem, terminal } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Asked, Editor, Seat } from '../../../application/gateway/terminal.ts';

// value: what a shell reads in a word beyond the word: a quote, an escape, a variable, a command run inside it, a
// pattern, a redirection, a pipe, a list, a group, a comment, a home's tilde, a history's mark or a new line.
const shellish = /[\n\r`$\\'"|&;<>()*?[\]{}~#!]/u;

// invariant: an editor is run with no shell, its name split into words at its spaces and tabs as a shell
// splits a plain one; a name a shell would read otherwise is refused, and so is one whose program is not named by its
// path from the root, since no PATH is searched for it here. One already split is a path found for a name and the words
// after it, which may hold a space.
export function editorOf(
    editor: Editor,
    file: string,
): { readonly args: readonly string[]; readonly program: string } {
    const split = typeof editor !== 'string';
    const typed = split ? editor.join(' ') : editor;
    if (shellish.test(split ? editor.slice(1).join(' ') : editor)) {
        throw noEditor.of(`${typed} holds words a shell reads, and Spwn runs it with no shell`);
    }
    const [program, ...words] = split
        ? editor
        : editor.split(/[ \t]+/u).filter((word) => word !== '');
    if (program?.startsWith('/') !== true) {
        throw noEditor.of(`${typed} is neither a plain name nor a path from the root`);
    }
    return { args: [...words, file], program };
}

// invariant: a person sits at this terminal when its three streams, input, output and errors, are each a terminal.
export function seated(answers: readonly object[]): boolean {
    return answers.length === 3 && answers.every((one) => 'value' in one && one.value === true);
}

// invariant: a program run at this terminal is handed the owner's home, the kind of his terminal and his language, as
// each is set, and no other variable.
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

// value: what lets go what was typed before, and reads the next line, asked for before a question is shown.
type Keys = ReturnType<ReturnType<typeof createSystem>['typing']>;

// value: the seat of the person at this terminal: whether one is there, read once as the command line starts, its
// keys, read as a person types them, its stream of refusals, where a question is asked, and the door a program
// is run at the terminal through, with the environment it is handed.
export class Terminal implements Seat {
    readonly #door: ReturnType<typeof terminal>;
    readonly #env: readonly string[];
    readonly #err: { readonly write: (text: string) => void };
    readonly #here: boolean;
    readonly #keys: () => Keys;

    constructor(seat: {
        readonly door: ReturnType<typeof terminal>;
        readonly env: readonly string[];
        readonly err: { readonly write: (text: string) => void };
        readonly here: boolean;
        readonly keys: () => Keys;
    }) {
        this.#door = seat.door;
        this.#env = seat.env;
        this.#err = seat.err;
        this.#here = seat.here;
        this.#keys = seat.keys;
    }

    here(): boolean {
        return this.#here;
    }

    // invariant: a question is what it is about, then the help of the input, then its name, on the stream of refusals; its
    // answer is the line typed and ended, its spaces cut. What was typed before is let go first, until nothing more
    // comes, so every key struck once the question shows is read. One whose answer lets a command do what it says is not
    // asked after that: more of the same may still come, and would be the answer. Nor is any at a terminal that lets
    // nothing go, or whose input does not end. Interrupted, it waits for no line and answers none.
    async ask(context: Context, input: Asked, about = ''): Promise<string> {
        const { signal } = context;
        const { promise, resolve } = Promise.withResolvers<string>();
        const interrupted = (): void => {
            resolve('');
        };
        const said = about === '' ? '' : `${about}\n`;
        signal.addEventListener('abort', interrupted, { once: true });
        try {
            const keys = await this.#keys();
            const came = await keys.dropped();
            if (signal.aborted) {
                return '';
            }
            if (came && input.confirms === true) {
                throw new Error('something was typed or pasted before the question');
            }
            this.#err.write(`${said}${input.help}\n${input.name}: `);
            const typed = await Promise.race([keys.line(), promise]);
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
