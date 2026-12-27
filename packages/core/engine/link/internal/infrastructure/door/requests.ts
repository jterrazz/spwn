import { most } from './wire.ts';

// value: what the bytes held say when a request's length refuses the connection.
export const refused = Symbol('refused');

// invariant: the bytes a connection of the agent sent are kept as they came, and joined once a whole request is held: a
// request is its length on four bytes then as many bytes; a length past 16 MiB, or of none, refuses the connection as
// soon as its four bytes are held.
export class Requests {
    #chunks: Buffer[] = [];
    #length = 0;

    add(bytes: Uint8Array): void {
        this.#chunks.push(Buffer.from(bytes));
        this.#length += bytes.length;
    }

    // value: the next whole request, none while its bytes are not all held, or `refused`.
    next(): Buffer | typeof refused | undefined {
        if (this.#length < 4) {
            return undefined;
        }
        const size = this.#joined(4).readUInt32BE(0);
        if (size > most || size === 0) {
            return refused;
        }
        if (this.#length < 4 + size) {
            return undefined;
        }
        const whole = this.#joined(4 + size);
        const rest = whole.subarray(4 + size);
        this.#chunks = rest.length === 0 ? [] : [rest];
        this.#length = rest.length;
        return whole.subarray(4, 4 + size);
    }

    // value: the first chunk held, every chunk joined into it first when it holds fewer bytes than asked.
    #joined(bytes: number): Buffer {
        const [first] = this.#chunks;
        if (first !== undefined && first.length >= bytes) {
            return first;
        }
        const whole = Buffer.concat(this.#chunks, this.#length);
        this.#chunks = [whole];
        return whole;
    }
}
