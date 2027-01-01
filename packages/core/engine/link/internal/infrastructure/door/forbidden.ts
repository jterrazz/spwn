// value: a far end that sent what ssh forbids, or asked for more than one connection is given, so it was ended.
export class ForbiddenError extends Error {
    override readonly name = 'ForbiddenError';

    constructor(what: string) {
        super(`the connection was ended, since the other side ${what}`);
    }
}
