// value: why a terminal has no name, when it is in one the system does not say all of: which of the choices kept may be
// its own by what the system did say, and whether that is enough to know them from those of another terminal.
export class UnnamedError extends Error {
    readonly known: boolean;
    readonly mine: (name: string) => boolean;
    override readonly name = 'UnnamedError';

    constructor(
        cause: unknown,
        own: { readonly known: boolean; readonly mine: (name: string) => boolean },
    ) {
        super('the system does not say which terminal this is', { cause });
        this.known = own.known;
        this.mine = own.mine;
    }
}
