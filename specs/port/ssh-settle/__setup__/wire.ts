import { createHash } from 'node:crypto';

const lengthOf = (bytes: Uint8Array): Buffer => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(bytes.length);
    return head;
};

// value: the bytes of a stream chunk, which a stream types as any and ssh2's channels and sockets all give as a Buffer.
export const bufferOf = (chunk: unknown): Buffer => {
    if (!Buffer.isBuffer(chunk)) {
        throw new TypeError('a stream gave something that is no bytes');
    }
    return chunk;
};

// value: one ssh `string`: its length on four bytes, then its bytes.
export const text = (field: string | Uint8Array): Buffer => {
    const bytes = typeof field === 'string' ? Buffer.from(field) : field;
    return Buffer.concat([lengthOf(bytes), bytes]);
};

export const marshal = (...fields: (string | Uint8Array)[]): Buffer =>
    Buffer.concat(fields.map(text));

export const uint32 = (value: number): Buffer => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(value);
    return bytes;
};

// value: an ssh `mpint` of a positive number held big-endian: no leading zero byte but the one a high bit asks for.
export const mpint = (magnitude: Uint8Array): Buffer => {
    let start = 0;
    while (start < magnitude.length && magnitude[start] === 0) {
        start += 1;
    }
    const trimmed = Buffer.from(magnitude.subarray(start));
    const high = trimmed.length > 0 && (trimmed[0] ?? 0) >= 0x80;
    return text(high ? Buffer.concat([Buffer.from([0]), trimmed]) : trimmed);
};

// value: a reader of the ssh wire, which answers undefined once what it is asked for is not there.
export class Reader {
    private rest: Buffer;

    constructor(bytes: Buffer) {
        this.rest = bytes;
    }

    byte(): number | undefined {
        const value = this.rest[0];
        if (value === undefined) {
            return undefined;
        }
        this.rest = this.rest.subarray(1);
        return value;
    }

    left(): number {
        return this.rest.length;
    }

    text(): Buffer | undefined {
        const size = this.uint32();
        if (size === undefined || size > this.rest.length) {
            return undefined;
        }
        const value = this.rest.subarray(0, size);
        this.rest = this.rest.subarray(size);
        return value;
    }

    uint32(): number | undefined {
        if (this.rest.length < 4) {
            return undefined;
        }
        const value = this.rest.readUInt32BE(0);
        this.rest = this.rest.subarray(4);
        return value;
    }
}

// value: a public key as the book reads one: its type and its base64, nothing after.
export const lineOf = (blob: Buffer): string => {
    const type = new Reader(blob).text();
    return `${type?.toString() ?? ''} ${blob.toString('base64')}`;
};

export const typeOf = (blob: Buffer): string => new Reader(blob).text()?.toString() ?? '';

// value: the print ssh writes of a key: `SHA256:` and the unpadded base64 of its blob's SHA-256.
export const fingerprintOf = (blob: Buffer): string =>
    `SHA256:${createHash('sha256').update(blob).digest('base64').replace(/[=]+$/u, '')}`;
