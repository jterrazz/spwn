// value: one stream of a program read as text as it comes: each chunk decoded on arrival, a letter cut between two
// chunks held until its end comes, so no chunk is kept once read and what is held stays near what was said.
type Text = { readonly add: (chunk: Uint8Array) => void; readonly text: () => string };

function texted(): Text {
    const decoder = new TextDecoder();
    let said = '';
    return {
        add: (chunk) => {
            said += decoder.decode(chunk, { stream: true });
        },
        text: () => said + decoder.decode(),
    };
}

// value: what a program says, kept to its bound in all, its two streams together; past it, `over` is said once, and
// what follows is read and dropped. Once the streams are let go, what still comes is dropped too.
export class Said {
    readonly #streams = { errors: texted(), output: texted() };
    over = false;
    closed = false;
    #kept = 0;
    readonly #most: number;

    constructor(most: number) {
        this.#most = most;
    }

    text(stream: 'errors' | 'output'): string {
        return this.#streams[stream].text();
    }

    // invariant: a chunk is kept whole or not at all, so what is kept never passes the bound; the first chunk past it
    // ends the group before the next is read, and every stream is read to its end, so no pipe is left full.
    async drain(
        next: () => Promise<Uint8Array | undefined>,
        into: 'errors' | 'output',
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
            this.#streams[into].add(chunk);
        }
    }
}
