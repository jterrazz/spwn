import { describe as described } from '@spwn/core/kernel/schema/schema';
import type { Shape, Wired } from '@spwn/core/kernel/schema/schema';

import { document, field } from './differential.ts';
import { isDocument } from './recordings.ts';
import type { Recorded } from './recordings.ts';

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

// value: what a line asks of a compared call: a line of the recording, the input built that it accepts, or the one
// built that it refuses.
export type Kind = 'accepted' | 'recorded' | 'refused';

export type Asking = { readonly kind: Kind; readonly line: string };

// invariant: a compared call is asked every line the recording holds of it, in the order recorded, then the input it
// accepts and the one it refuses, both built from the document it declares; a line is asked once, under the first kind
// that names it.
export function askings(
    call: string,
    reads: Wired<unknown>,
    lines: readonly Recorded[],
): { readonly asked: readonly Asking[]; readonly refused: readonly string[] } {
    const two = built(call, reads);
    const made: readonly Asking[] =
        typeof two === 'string'
            ? []
            : [
                  { kind: 'accepted', line: two.accepted },
                  { kind: 'refused', line: two.refused },
              ];
    const all: readonly Asking[] = [
        ...lines
            .filter((one) => one.call === call)
            .map((one): Asking => ({ kind: 'recorded', line: one.asked })),
        ...made,
    ];
    const seen = new Set<string>();
    return {
        asked: all.filter((one) => {
            const first = !seen.has(one.line);
            seen.add(one.line);
            return first;
        }),
        refused: typeof two === 'string' ? [two] : [],
    };
}

// value: whether a line asks its call with an empty input and nothing else: `{}`, which compares a refusal's wording
// at most and no behaviour.
export function bare(line: string): boolean {
    const read = document(line);
    const input = field(read, 'input');
    return (
        isDocument(read) &&
        Object.keys(read).length === 2 &&
        isDocument(input) &&
        Object.keys(input).length === 0
    );
}

// invariant: a call the differential compares is compared on lines that ask more than `{}`: `compared.txt` lists it with
// the lines it was asked, and one of them gives its input; `{}` alone compares a refusal's wording and no behaviour.
export function askedBare(
    compared: readonly string[],
    asked: ReadonlyMap<string, readonly Asking[]>,
): readonly string[] {
    return compared.flatMap((call) => {
        const lines = asked.get(call);
        if (lines === undefined) {
            return [
                `compared.txt does not list ${call} as compared with the lines it was asked: run make port-differential ORACLE=record`,
            ];
        }
        return lines.every((one) => bare(one.line))
            ? [
                  `the differential compares ${call} by \`{}\` alone: ask it its recorded lines and an input it accepts and one it refuses`,
              ]
            : [];
    });
}

const kinds: Readonly<Record<string, Kind>> = {
    accepted: 'accepted',
    recorded: 'recorded',
    refused: 'refused',
};

// value: the lines `compared.txt` writes under a compared call: two spaces, the kind, then the line.
export function writtenAskings(asked: readonly Asking[]): string {
    return asked.map((one) => `  ${one.kind} ${one.line}\n`).join('');
}

// invariant: `compared.txt` is read back as the differential wrote it: each call `<call> compared` or `<call> unknown to
// the port`, the lines a compared call was asked under it.
export function comparedOf(text: string): ReadonlyMap<string, readonly Asking[]> {
    const read = new Map<string, Asking[]>();
    let current: Asking[] | undefined;
    for (const line of text.split('\n')) {
        const asking = /^ {2}(?<kind>accepted|recorded|refused) (?<line>.+)$/u.exec(line)?.groups;
        const kind = kinds[asking?.kind ?? ''];
        if (asking !== undefined && kind !== undefined && current !== undefined) {
            current.push({ kind, line: asking.line ?? '' });
        } else if (line.endsWith(' compared')) {
            current = [];
            read.set(line.slice(0, -' compared'.length), current);
        } else {
            current = undefined;
        }
    }
    return read;
}
