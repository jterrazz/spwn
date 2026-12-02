// value: what a command run in a guest printed on each stream, and the status it ended with.
export type Ran = { readonly errors: string; readonly exit: number; readonly output: string };

// value: a command cut by its context, with what it had printed when it was.
export class CutError extends Error {
    override readonly name = 'CutError';
    readonly ran: Ran;

    constructor(ran: Ran) {
        super('the command was cut by its context');
        this.ran = ran;
    }
}
