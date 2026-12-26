// value: one stream of a program read as text as it comes: each chunk decoded on arrival, a letter cut between two
// chunks held until its end comes, so no chunk is kept once read and what is held stays near what was said.
type Text = { readonly add: (chunk: Uint8Array) => string; readonly text: () => string };

function texted(): Text {
    const decoder = new TextDecoder();
    let said = '';
    return {
        add: (chunk) => {
            const piece = decoder.decode(chunk, { stream: true });
            said += piece;
            return piece;
        },
        text: () => said + decoder.decode(),
    };
}

// value: what a program says, kept to its bound in all, its two streams together; past it, `over` is said once, and
// what follows is read and dropped. Once the streams are let go, what still comes is dropped too. Asked for its
// bytes, it keeps its output's chunks as read too, within the same bound.
export class Said {
    readonly #streams = { errors: texted(), output: texted() };
    readonly #chunks: Uint8Array[] | undefined;
    over = false;
    closed = false;
    #kept = 0;
    readonly #most: number;

    constructor(most: number, bytes = false) {
        this.#most = most;
        this.#chunks = bytes ? [] : undefined;
    }

    text(stream: 'errors' | 'output'): string {
        return this.#streams[stream].text();
    }

    // value: the output as the bytes it said, none when they were not asked for.
    bytes(): Uint8Array | undefined {
        if (this.#chunks === undefined) {
            return undefined;
        }
        const whole = new Uint8Array(this.#chunks.reduce((sum, chunk) => sum + chunk.length, 0));
        let at = 0;
        for (const chunk of this.#chunks) {
            whole.set(chunk, at);
            at += chunk.length;
        }
        return whole;
    }

    // invariant: a chunk is kept whole or not at all, so what is kept never passes the bound; the first chunk past it
    // ends the group before the next is read, and every stream is read to its end, so no pipe is left full. What is
    // kept is told to each hearer as it is read, a letter cut between two chunks once whole, and to `told` as the bytes
    // read; a hearer that throws is passed over.
    async drain(
        next: () => Promise<Uint8Array | undefined>,
        into: 'errors' | 'output',
        asked: {
            readonly end: () => Promise<void>;
            readonly heard?: readonly (((said: string) => void) | undefined)[];
            readonly told?: (chunk: Uint8Array) => void;
        },
    ): Promise<void> {
        const { end, heard = [], told } = asked;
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
            if (into === 'output') {
                this.#chunks?.push(chunk.slice());
                told?.(chunk.slice());
            }
            const piece = this.#streams[into].add(chunk);
            for (const hear of piece === '' ? [] : heard) {
                toldTo(hear, piece);
            }
        }
    }
}

function toldTo(heard: ((said: string) => void) | undefined, piece: string): void {
    try {
        heard?.(piece);
    } catch {
        return;
    }
}
