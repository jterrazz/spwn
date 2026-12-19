import { createHash } from 'node:crypto';

const lengthOf = (bytes: Uint8Array): Buffer => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(bytes.length);
    return head;
};

// value: the bytes of a stream chunk, which a stream types as any and ssh2's channels and sockets all give as a Buffer.
export function bufferOf(chunk: unknown): Buffer {
    if (!Buffer.isBuffer(chunk)) {
        throw new TypeError('a stream gave something that is no bytes');
    }
    return chunk;
}

// value: one ssh `string`: its length on four bytes, then its bytes.
export function text(field: string | Uint8Array): Buffer {
    const bytes = typeof field === 'string' ? Buffer.from(field) : field;
    return Buffer.concat([lengthOf(bytes), bytes]);
}

export function marshal(...fields: readonly (string | Uint8Array)[]): Buffer {
    return Buffer.concat(fields.map((field) => text(field)));
}

export function uint32(value: number): Buffer {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(value);
    return bytes;
}

// value: an ssh `mpint` of a positive number held big-endian: no leading zero byte but the one a high bit asks for.
export function mpint(magnitude: Uint8Array): Buffer {
    let start = 0;
    while (start < magnitude.length && magnitude[start] === 0) {
        start += 1;
    }
    const trimmed = Buffer.from(magnitude.subarray(start));
    const high = trimmed.length > 0 && (trimmed[0] ?? 0) >= 0x80;
    return text(high ? Buffer.concat([Buffer.from([0]), trimmed]) : trimmed);
}

// value: a reader of the ssh wire, which answers undefined once what it is asked for is not there.
export class Reader {
    #rest: Buffer;

    constructor(bytes: Uint8Array) {
        this.#rest = Buffer.from(bytes);
    }

    byte(): number | undefined {
        const value = this.#rest[0];
        if (value === undefined) {
            return undefined;
        }
        this.#rest = this.#rest.subarray(1);
        return value;
    }

    left(): number {
        return this.#rest.length;
    }

    text(): Buffer | undefined {
        const size = this.uint32();
        if (size === undefined || size > this.#rest.length) {
            return undefined;
        }
        const value = this.#rest.subarray(0, size);
        this.#rest = this.#rest.subarray(size);
        return value;
    }

    uint32(): number | undefined {
        if (this.#rest.length < 4) {
            return undefined;
        }
        const value = this.#rest.readUInt32BE(0);
        this.#rest = this.#rest.subarray(4);
        return value;
    }
}

// value: a public key as the book reads one: its type and its base64, nothing after.
export function lineOf(blob: Uint8Array): string {
    return `${typeOf(blob)} ${Buffer.from(blob).toString('base64')}`;
}

export function typeOf(blob: Uint8Array): string {
    return new Reader(blob).text()?.toString() ?? '';
}

// value: the key a line holds, its type checked against the blob's own: none for a line of anything else.
export function blobOf(line: string): Buffer | undefined {
    const [type, encoded] = line.trim().split(/\s+/u);
    if (type === undefined || encoded === undefined) {
        return undefined;
    }
    const blob = Buffer.from(encoded, 'base64');
    return blob.toString('base64') === encoded && typeOf(blob) === type ? blob : undefined;
}

// value: the print ssh writes of a key: `SHA256:` and the unpadded base64 of its blob's SHA-256.
export function fingerprintOf(blob: Uint8Array): string {
    return `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/[=]+$/u, '')}`;
}
