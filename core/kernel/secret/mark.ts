import { createHash, createHmac } from 'node:crypto';

import type { Value } from './value.ts';

// value: how a private input is named in what a person is shown: the same word for the same bytes, and no more.
export type Mark = (input: Value) => string;

// invariant: a mark tells nothing to whoever has not the key it was taken with: a plain sum of a short secret is
// guessed from the sum alone. So a digest a person is shown binds a secret by its mark, never by a sum of its own. An
// input that is none (`known`) is marked by its sum, the same whatever the key.
export function markedBy(key: () => Uint8Array): Mark {
    return (input) => {
        if (input.empty()) {
            return '';
        }
        const sum = input.lasting() ? createHash('sha256') : createHmac('sha256', key());
        return sum.update(input.reveal() ?? '').digest('hex');
    };
}
