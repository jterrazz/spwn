import type { terminal } from '@spwn/core/engine/system';
import type { Input } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Seat } from '../../../application/gateway/terminal.ts';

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
    // typed, its spaces cut.
    async ask(input: Input): Promise<string> {
        this.#err.write(`${input.help}\n${input.name}: `);
        return (await this.#in()).trim();
    }

    // invariant: the editor is run by the shell, since it may carry its own words, with the file as its one argument
    // and never inside the words of the shell, at this terminal through the door; Spwn writes nothing of the file.
    async edit(context: Context, editor: string, file: string): Promise<number> {
        return await this.#door.attend(context, {
            args: ['-c', `${editor} "$1"`, 'sh', file],
            env: this.#env,
            program: '/bin/sh',
        });
    }

    // invariant: a session is the program run by its path, its words handed as they are, never through a shell, at
    // this terminal through the door, its standard streams the command line's; its exit is the program's.
    async session(context: Context, program: string, args: readonly string[]): Promise<number> {
        return await this.#door.attend(context, { args, env: this.#env, program });
    }
}
