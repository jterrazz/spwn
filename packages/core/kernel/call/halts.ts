import type { Meta } from './meta.ts';

// value: whether a call asked with that input, as it is sent, stops when the person who asked it goes.
export function halts(meta: Meta, raw: string): boolean {
    return typeof meta.halts === 'function' ? meta.halts(raw) : meta.halts === true;
}
