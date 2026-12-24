import type { Ran } from './local.ts';

const encoder = new TextEncoder();

// value: the bytes a program printed when they are no UTF-8 text, so its output read as text is not what it printed;
// nothing for a text, which its output holds whole.
export function untexted({ bytes, output }: Pick<Ran, 'bytes' | 'output'>): Pick<Ran, 'bytes'> {
    return bytes === undefined || Buffer.from(encoder.encode(output)).equals(bytes)
        ? {}
        : { bytes };
}
