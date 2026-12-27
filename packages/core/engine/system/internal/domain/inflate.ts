// invariant: a deflate stream (RFC 1951) is read a block at a time and handed out in pieces as its reader pulls them,
// so a stream that says more than its reader takes is never made whole: a bound is held as the bytes come, never as a
// header claims. Every malformed stream throws; nothing is guessed. Bits are read in arithmetic alone.

const lengthBase = [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131,
    163, 195, 227, 258,
] as const;
const lengthExtra = [
    0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
] as const;
const distanceBase = [
    1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049,
    3073, 4097, 6145, 8193, 12_289, 16_385, 24_577,
] as const;
const distanceExtra = [
    0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13,
    13,
] as const;
const order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15] as const;
const window = 32_768;
const piece = 65_536;

// value: a canonical Huffman code, as counts of codes per length and the symbols in code order.
type Code = { readonly counts: Int32Array; readonly symbols: Int32Array };

function codeOf(lengths: readonly number[]): Code {
    const counts = new Int32Array(16);
    for (const length of lengths) {
        counts[length] = (counts[length] ?? 0) + 1;
    }
    const offsets = new Int32Array(16);
    for (let length = 1; length < 15; length += 1) {
        offsets[length + 1] = (offsets[length] ?? 0) + (counts[length] ?? 0);
    }
    const symbols = new Int32Array(lengths.length);
    for (const [symbol, length] of lengths.entries()) {
        if (length !== 0) {
            symbols[offsets[length] ?? 0] = symbol;
            offsets[length] = (offsets[length] ?? 0) + 1;
        }
    }
    return { counts, symbols };
}

const fixedLengths = codeOf([
    ...Array.from({ length: 144 }, () => 8),
    ...Array.from({ length: 112 }, () => 9),
    ...Array.from({ length: 24 }, () => 7),
    ...Array.from({ length: 8 }, () => 8),
]);
const fixedDistances = codeOf(Array.from({ length: 30 }, () => 5));

export class Inflater {
    readonly #input: Uint8Array;
    #at: number;
    #hold = 0;
    #held = 0;
    #out = new Uint8Array(window + piece + 258);
    #written = 0;
    #emitted = 0;
    #total = 0;
    #last = false;
    #done = false;
    #current: readonly [Code, Code] | undefined;

    constructor(input: Uint8Array, at = 0) {
        this.#input = input;
        this.#at = at;
    }

    // value: the place of the first byte after the stream, once it ended.
    get end(): number {
        return this.#at;
    }

    get ended(): boolean {
        return this.#done && this.#emitted === this.#written;
    }

    // value: the next piece of what the stream says, nothing once it ended.
    next(): Uint8Array | undefined {
        while (!this.#done && this.#written - this.#emitted < piece) {
            this.#block();
        }
        if (this.#emitted === this.#written) {
            return undefined;
        }
        const told = this.#out.slice(this.#emitted, this.#written);
        this.#emitted = this.#written;
        if (this.#written > window + piece) {
            this.#out.copyWithin(0, this.#written - window, this.#written);
            this.#written = window;
            this.#emitted = window;
        }
        return told;
    }

    #bits(count: number): number {
        while (this.#held < count) {
            const byte = this.#input[this.#at];
            if (byte === undefined) {
                throw new Error('the stream ends before its last block');
            }
            this.#hold += byte * 2 ** this.#held;
            this.#held += 8;
            this.#at += 1;
        }
        const told = this.#hold % 2 ** count;
        this.#hold = Math.floor(this.#hold / 2 ** count);
        this.#held -= count;
        return told;
    }

    #put(byte: number): void {
        this.#out[this.#written] = byte;
        this.#written += 1;
        this.#total += 1;
    }

    // invariant: a block of codes is read on across pulls until its end, so one block that says more than a piece is
    // handed out a piece at a time; the stream is done once its last block ended.
    #block(): void {
        if (this.#current !== undefined) {
            this.#codes();
            return;
        }
        if (this.#last) {
            this.#done = true;
            this.#hold = 0;
            this.#held = 0;
            return;
        }
        this.#last = this.#bits(1) === 1;
        const kind = this.#bits(2);
        if (kind === 0) {
            this.#stored();
        } else if (kind === 1) {
            this.#current = [fixedLengths, fixedDistances];
            this.#codes();
        } else if (kind === 2) {
            this.#current = this.#dynamic();
            this.#codes();
        } else {
            throw new Error('a block of an unknown kind');
        }
    }

    #stored(): void {
        this.#hold = 0;
        this.#held = 0;
        const length = this.#bits(16);
        if (this.#bits(16) !== 0xff_ff - length) {
            throw new Error('a stored block whose length does not hold');
        }
        if (this.#at + length > this.#input.length) {
            throw new Error('the stream ends inside a stored block');
        }
        this.#makeRoom(length);
        for (const byte of this.#input.subarray(this.#at, this.#at + length)) {
            this.#put(byte);
        }
        this.#at += length;
    }

    #makeRoom(length: number): void {
        if (this.#written + length > this.#out.length) {
            const grown = new Uint8Array(this.#written + length + 258);
            grown.set(this.#out.subarray(0, this.#written));
            this.#out = grown;
        }
    }

    #decode(code: Code): number {
        let read = 0;
        let first = 0;
        let index = 0;
        for (let length = 1; length < 16; length += 1) {
            read += this.#bits(1);
            const count = code.counts[length] ?? 0;
            if (read - count < first) {
                return code.symbols[index + read - first] ?? 0;
            }
            index += count;
            first = (first + count) * 2;
            read *= 2;
        }
        throw new Error('a code no table holds');
    }

    #dynamic(): readonly [Code, Code] {
        const literals = this.#bits(5) + 257;
        const distances = this.#bits(5) + 1;
        const codes = this.#bits(4) + 4;
        if (literals > 286 || distances > 30) {
            throw new Error('more codes than a block may say');
        }
        const lengths = Array.from({ length: 19 }, () => 0);
        for (const at of order.slice(0, codes)) {
            lengths[at] = this.#bits(3);
        }
        const lengthCode = codeOf(lengths);
        const said: number[] = [];
        while (said.length < literals + distances) {
            const symbol = this.#decode(lengthCode);
            if (symbol < 16) {
                said.push(symbol);
                continue;
            }
            const [value, repeat] = this.#repeated(symbol, said);
            if (said.length + repeat > literals + distances) {
                throw new Error('lengths past the codes said');
            }
            said.push(...Array.from({ length: repeat }, () => value));
        }
        if ((said[256] ?? 0) === 0) {
            throw new Error('a block with no end');
        }
        return [codeOf(said.slice(0, literals)), codeOf(said.slice(literals))];
    }

    #repeated(symbol: number, said: readonly number[]): readonly [number, number] {
        if (symbol === 16) {
            if (said.length === 0) {
                throw new Error('a length repeated before any');
            }
            return [said.at(-1) ?? 0, 3 + this.#bits(2)];
        }
        return symbol === 17 ? [0, 3 + this.#bits(3)] : [0, 11 + this.#bits(7)];
    }

    #codes(): void {
        if (this.#current === undefined) {
            return;
        }
        const [lengths, distances] = this.#current;
        for (let symbol = this.#decode(lengths); symbol !== 256; symbol = this.#decode(lengths)) {
            if (symbol < 256) {
                this.#makeRoom(1);
                this.#put(symbol);
                continue;
            }
            this.#copy(symbol, distances);
            if (this.#written - this.#emitted >= piece) {
                return;
            }
        }
        this.#current = undefined;
    }

    #copy(symbol: number, distances: Code): void {
        const at = symbol - 257;
        if (at >= 29) {
            throw new Error('a length no table holds');
        }
        const length = (lengthBase[at] ?? 0) + this.#bits(lengthExtra[at] ?? 0);
        const far = this.#decode(distances);
        if (far >= 30) {
            throw new Error('a distance no table holds');
        }
        const distance = (distanceBase[far] ?? 0) + this.#bits(distanceExtra[far] ?? 0);
        if (distance > this.#total || distance > this.#written) {
            throw new Error('a distance before the stream began');
        }
        this.#makeRoom(length);
        for (let copied = 0; copied < length; copied += 1) {
            this.#put(this.#out[this.#written - distance] ?? 0);
        }
    }
}
