import { describe as described } from '@spwn/core/kernel/schema/schema';
import type { Shape, Wired } from '@spwn/core/kernel/schema/schema';

import { isDocument } from './recordings.ts';

// value: the key a refused input adds beside the fields the call reads, one no field bears in any case.
function undeclared(keys: readonly string[]): string {
    let key = 'undeclared';
    while (keys.some((one) => one.toLowerCase() === key.toLowerCase())) {
        key = `${key}-again`;
    }
    return key;
}

type Built = { readonly unbuilt: string } | { readonly value: unknown };

// value: a value of a shape a call reads, or the form no value is built for: a text, the first of a closed list of
// words, a list of one, a document with every field it holds.
function valueOf(shape: Shape): Built {
    switch (shape.form) {
        case 'text': {
            return { value: 'spwn' };
        }
        case 'word': {
            return { value: shape.words[0]?.value ?? '' };
        }
        case 'list': {
            const held = shape.of === null ? { unbuilt: 'list of nothing' } : valueOf(shape.of);
            return 'value' in held ? { value: [held.value] } : held;
        }
        case 'object': {
            const fields: [string, unknown][] = [];
            for (const one of shape.fields) {
                const held = valueOf(one.shape);
                if (!('value' in held)) {
                    return held;
                }
                fields.push([one.key, held.value]);
            }
            return { value: Object.fromEntries(fields) };
        }
        default: {
            return { unbuilt: shape.form };
        }
    }
}

// value: the line of a call asked with an input.
export function lineOf(call: string, input: unknown): string {
    return JSON.stringify({ call, input });
}

// value: the two lines built from the document a call declares it reads: one it accepts, every field it reads given a
// value, and one it refuses, the same with a key it does not read; or why none is built.
export function built(
    call: string,
    reads: Wired<unknown>,
): string | { readonly accepted: string; readonly refused: string } {
    const held = valueOf(described(reads));
    if (!('value' in held)) {
        return `no input of ${call} is built: it reads a ${held.unbuilt}, which the differential builds no value of`;
    }
    if (!isDocument(held.value)) {
        return `no input of ${call} is built: it reads no document`;
    }
    return {
        accepted: lineOf(call, held.value),
        refused: lineOf(call, { ...held.value, [undeclared(Object.keys(held.value))]: true }),
    };
}
