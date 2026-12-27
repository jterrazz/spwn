// value: why a file is past its bound: the bytes it holds, and the most a read of it takes.
export class PastError extends Error {
    override readonly name = 'PastError';
    readonly size: number;

    constructor(size: number, most: number) {
        super(`it holds ${String(size)} bytes, and ${String(most)} are read at most`);
        this.size = size;
    }
}
