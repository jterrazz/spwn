import { deflateRawSync, gzipSync } from 'node:zlib';

import { crc32 } from '../../../internal/domain/crc.ts';

// value: one entry a suite writes into an archive: a folder when its name ends in a slash, a link when it names one,
// a second name of a file before it when it names one in `hard`, which a tar alone can say, else a file of its body;
// `setuid` asks the setuid and setgid bits beside the bits it runs with, and `bits` says its own bits of permission.
export type Entry = {
    readonly bits?: number;
    readonly body?: string;
    readonly hard?: string;
    readonly link?: string;
    readonly name: string;
    readonly runs?: boolean;
    readonly setuid?: boolean;
};

const encoder = new TextEncoder();

function modeOf(entry: Entry): number {
    const raised = entry.setuid === true ? 0o6000 : 0;
    if (entry.name.endsWith('/')) {
        return 0o4_0000 + (entry.bits ?? 0o755) + raised;
    }
    if (entry.link !== undefined) {
        return 0o12_0777 + raised;
    }
    return 0o10_0000 + (entry.bits ?? (entry.runs === true ? 0o755 : 0o644)) + raised;
}

class Written {
    readonly #parts: number[] = [];

    get length(): number {
        return this.#parts.length;
    }

    u16(value: number): this {
        this.#parts.push(value % 0x1_00, Math.floor(value / 0x1_00) % 0x1_00);
        return this;
    }

    u32(value: number): this {
        return this.u16(value % 0x1_00_00).u16(Math.floor(value / 0x1_00_00) % 0x1_00_00);
    }

    bytes(given: Uint8Array): this {
        this.#parts.push(...given);
        return this;
    }

    done(): Uint8Array {
        return Uint8Array.from(this.#parts);
    }
}

// value: a zip as Go's writer makes one: each entry deflated, made by Unix, its mode in the high bits of its
// external attributes.
export function zip(...entries: readonly Entry[]): Uint8Array {
    const out = new Written();
    const central = new Written();
    for (const entry of entries) {
        const name = encoder.encode(entry.name);
        const body = encoder.encode(entry.link ?? entry.body ?? '');
        const packed = deflateRawSync(body);
        const sum = crc32(body);
        const at = out.length;
        out.u32(0x04_03_4b_50).u16(20).u16(0).u16(8).u16(0).u16(0x21);
        out.u32(sum).u32(packed.length).u32(body.length).u16(name.length).u16(0);
        out.bytes(name).bytes(packed);
        central.u32(0x02_01_4b_50).u16(0x03_14).u16(20).u16(0).u16(8).u16(0).u16(0x21);
        central.u32(sum).u32(packed.length).u32(body.length).u16(name.length);
        central.u16(0).u16(0).u16(0).u16(0);
        central.u32(modeOf(entry) * 0x1_00_00 + (entry.name.endsWith('/') ? 0x10 : 0)).u32(at);
        central.bytes(name);
    }
    const directory = central.done();
    const start = out.length;
    out.bytes(directory);
    out.u32(0x06_05_4b_50).u16(0).u16(0).u16(entries.length).u16(entries.length);
    out.u32(directory.length).u32(start).u16(0);
    return out.done();
}

function field(block: Uint8Array, at: number, width: number, value: string): void {
    block.set(encoder.encode(value).subarray(0, width), at);
}

function octal(value: number, width: number): string {
    return `${value.toString(8).padStart(width - 1, '0')}\0`;
}

function header(entry: Entry, size: number): Uint8Array {
    const block = new Uint8Array(512);
    let flag = '0';
    const mode = modeOf(entry) % 0o1_0000;
    if (entry.name.endsWith('/')) {
        flag = '5';
    } else if (entry.link !== undefined) {
        flag = '2';
    } else if (entry.hard !== undefined) {
        flag = '1';
    }
    field(block, 0, 100, entry.name);
    field(block, 100, 8, octal(entry.link === undefined ? mode : 0o644, 8));
    field(block, 108, 8, octal(0, 8));
    field(block, 116, 8, octal(0, 8));
    field(block, 124, 12, octal(size, 12));
    field(block, 136, 12, octal(0, 12));
    field(block, 148, 8, '        ');
    field(block, 156, 1, flag);
    field(block, 157, 100, entry.link ?? entry.hard ?? '');
    field(block, 257, 8, 'ustar\u000000');
    field(
        block,
        148,
        8,
        octal(
            block.reduce((sum, one) => sum + one, 0),
            7,
        ),
    );
    return block;
}

// value: a gzipped tar of ustar headers, as Go's writer makes one for these plain names.
export function tarGz(...entries: readonly Entry[]): Uint8Array {
    const blocks: Uint8Array[] = [];
    for (const entry of entries) {
        const body =
            entry.name.endsWith('/') || entry.link !== undefined || entry.hard !== undefined
                ? new Uint8Array()
                : encoder.encode(entry.body ?? '');
        blocks.push(
            header(entry, body.length),
            body,
            new Uint8Array((512 - (body.length % 512)) % 512),
        );
    }
    blocks.push(new Uint8Array(1024));
    const whole = new Uint8Array(blocks.reduce((sum, one) => sum + one.length, 0));
    let at = 0;
    for (const block of blocks) {
        whole.set(block, at);
        at += block.length;
    }
    return new Uint8Array(gzipSync(whole));
}
