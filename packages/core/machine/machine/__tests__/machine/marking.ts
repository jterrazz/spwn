import type { Copies } from '../../internal/application/gateway/copies.ts';
import { Marks } from '../../internal/application/marks.ts';
import { unkept } from '../../internal/infrastructure/memory/copies.ts';

// value: a separate stream per proof, shared by every run over its shelf.
export function numbers(): (count: number) => Uint8Array {
    let next = 0;
    return (count) => {
        const bytes = new Uint8Array(count);
        new DataView(bytes.buffer).setUint32(count - 4, ++next);
        return bytes;
    };
}

export function copyMarks(copies: Copies = unkept()): Marks {
    return new Marks(copies, numbers());
}
