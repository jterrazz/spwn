// value: what a stream said, its chunks read as one text, so a letter cut between two chunks is read whole.
export function text(chunks: readonly Uint8Array[]): string {
    const whole = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
    let at = 0;
    for (const chunk of chunks) {
        whole.set(chunk, at);
        at += chunk.length;
    }
    return new TextDecoder().decode(whole);
}

// value: what a program says, kept to its bound in all, its two streams together; past it, `over` is said once, and
// what follows is read and dropped. Once the streams are let go, what still comes is dropped too.
export class Said {
    readonly output: Uint8Array[] = [];
    readonly errors: Uint8Array[] = [];
    over = false;
    closed = false;
    #kept = 0;
    readonly #most: number;

    constructor(most: number) {
        this.#most = most;
    }

    // invariant: a chunk is kept whole or not at all, so what is kept never passes the bound; the first chunk past it
    // ends the group before the next is read, and every stream is read to its end, so no pipe is left full.
    async drain(
        next: () => Promise<Uint8Array | undefined>,
        into: Uint8Array[],
        end: () => Promise<void>,
    ): Promise<void> {
        for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
            if (this.over || this.closed) {
                continue;
            }
            if (this.#kept + chunk.length > this.#most) {
                this.over = true;
                await end();
                continue;
            }
            this.#kept += chunk.length;
            into.push(chunk);
        }
    }
}
