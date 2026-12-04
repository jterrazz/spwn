import { describe as described } from '@spwn/core/kernel/schema/schema';
import type { Shape, Wired } from '@spwn/core/kernel/schema/schema';

import { called, document } from './differential.ts';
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

// value: what a line asks of a compared call: a line of the recording, `recorded` once the oracle answered it and
// `recorded-refusal` once it refused it; an input written in `accepted.txt`; the input built to be accepted, `accepted`
// once the oracle answered it and `unaccepted` once it refused it, or `refusal` for a call compared on its refusal; the
// input built to be refused; or the accepted line of a watch, `held` open with nothing told.
export type Kind =
    | 'accepted'
    | 'held'
    | 'recorded'
    | 'recorded-refusal'
    | 'refusal'
    | 'refused'
    | 'unaccepted'
    | 'written';

// value: the kinds of a line on which a call is compared: one the oracle answered, or the refusal of a call no empty
// home accepts.
const comparedKinds: ReadonlySet<Kind> = new Set(['accepted', 'recorded', 'refusal', 'written']);

// value: the repair when a call has no line the oracle answered.
const repair =
    'write an accepted input in `specs/port/accepted.txt`, or the call in `specs/port/refused.txt` when no empty home accepts it';

export type Asking = { readonly kind: Kind; readonly line: string };

// invariant: a compared call is asked every line the recording holds of it, in the order recorded, every line written
// for it in `accepted.txt` and in `refused.txt`, then the input it accepts and the one it refuses, both built from the
// document it declares; each kind is listed, and the engines are asked a line once however many kinds name it.
export function askings(
    call: string,
    reads: Wired<unknown>,
    given: {
        readonly lines: readonly Recorded[];
        readonly refusals?: readonly string[];
        readonly written: readonly string[];
    },
): { readonly asked: readonly Asking[]; readonly refused: readonly string[] } {
    const two = built(call, reads);
    const made: readonly Asking[] =
        typeof two === 'string'
            ? []
            : [
                  { kind: 'accepted', line: two.accepted },
                  { kind: 'refused', line: two.refused },
              ];
    return {
        asked: [
            ...given.lines
                .filter((one) => one.call === call)
                .map((one): Asking => ({ kind: 'recorded', line: one.asked })),
            ...given.written.map((line): Asking => ({ kind: 'written', line })),
            ...(given.refusals ?? []).map((line): Asking => ({ kind: 'refusal', line })),
            ...made,
        ],
        refused: typeof two === 'string' ? [two] : [],
    };
}

// invariant: every line is asked before a line that may end the engine: a quit's lines, then a restart's, which starts
// it again, last of all; each one's refused lines before those it may run, so no line is asked of an engine ending.
export function endingLast(
    lines: readonly string[],
    refusing: ReadonlySet<string>,
): readonly string[] {
    const rank = (line: string): number => {
        const at = ['engine.quit', 'engine.restart'].indexOf(called(line));
        return at === -1 ? 0 : at * 2 + (refusing.has(line) ? 1 : 2);
    };
    return lines.toSorted((one, other) => rank(one) - rank(other));
}

// invariant: a watch is compared by its refusals, the lines of `refused.txt` and the input built to be refused, since a
// watch answers until its asker leaves, so an accepted one never closes; its accepted line is `held`, asked of both
// engines only to see each hold it open with nothing told (`socket.ts`, `stillHeld`). A watch the port declares with no
// line of `refused.txt` is compared on nothing, and differs.
export function watched(
    call: string,
    asked: readonly Asking[],
): { readonly asked: readonly Asking[]; readonly refused: readonly string[] } {
    const kept = asked.flatMap((one): readonly Asking[] => {
        if (one.kind === 'accepted') {
            return [{ kind: 'held', line: one.line }];
        }
        return one.kind === 'refusal' || one.kind === 'refused' ? [one] : [];
    });
    return {
        asked: kept,
        refused: kept.some((one) => one.kind === 'refusal')
            ? []
            : [
                  `${call} is a watch, compared by its refusals alone, and no line of refused.txt asks it`,
              ],
    };
}

// value: whether an engine's answer to a line is an answer, not a failure.
export function answered(told: string): boolean {
    const read = document(told.trim());
    return isDocument(read) && 'answer' in read && !('failure' in read);
}

function judgedKind(one: Asking, oracle: (line: string) => string): Kind {
    if (one.kind === 'accepted' && !answered(oracle(one.line))) {
        return 'unaccepted';
    }
    return one.kind === 'recorded' && !answered(oracle(one.line)) ? 'recorded-refusal' : one.kind;
}

// value: the code of the failure an answer tells, empty when it tells none.
function codeOf(told: string): string {
    const read = document(told);
    const { failure } = isDocument(read) ? read : {};
    return isDocument(failure) && typeof failure.code === 'string' ? failure.code : '';
}

// invariant: the oracle judges the inputs of a call: an input written must be answered, the input built to be refused
// must be refused, the input built to be accepted is `accepted` when the oracle answers it, and a recorded line is
// `recorded` when it answers it; when it refuses the built input, the call is compared only once a recorded line or an
// input written in `accepted.txt` is answered, never on its built input: the rule `askedUnanswered` holds at the layer.
// A call no empty home accepts is compared on its `refusal`, a line of `refused.txt`, which the oracle must refuse with
// the very code written there, the deep refusal past every confirmation, and both engines with the same failure, code
// and sentence; the oracle answering it makes the line stale.
export function judgedAskings(
    call: string,
    asked: readonly Asking[],
    oracle: (line: string) => string,
    expected: ReadonlyMap<string, string> = new Map(),
): { readonly asked: readonly Asking[]; readonly differences: readonly string[] } {
    const judged = asked.map((one): Asking => ({ ...one, kind: judgedKind(one, oracle) }));
    const otherwise = judged.some(
        (one) => one.kind === 'recorded' || one.kind === 'written' || one.kind === 'refusal',
    );
    return {
        asked: judged,
        differences: judged.flatMap((one) => {
            const told = oracle(one.line).trim();
            if (one.kind === 'refusal' && answered(told)) {
                return [
                    `refused.txt writes ${one.line} as refused, and the oracle answers it: ${told}`,
                ];
            }
            if (one.kind === 'refusal' && codeOf(told) !== expected.get(one.line)) {
                return [
                    `refused.txt expects ${expected.get(one.line) ?? 'no code'} of ${one.line}, and the oracle told ${told}`,
                ];
            }
            if (one.kind === 'written' && !answered(told)) {
                return [
                    `the oracle refuses the input written for ${call} in accepted.txt, ${one.line}: ${told}`,
                ];
            }
            if (one.kind === 'refused' && answered(told)) {
                return [
                    `the oracle answers the input built for ${call} to be refused, ${one.line}: ${told}`,
                ];
            }
            return one.kind === 'unaccepted' && !otherwise
                ? [
                      `the oracle refuses the input built for ${call}, ${one.line}: ${told}; ${repair}`,
                  ]
                : [];
        }),
    };
}

// invariant: a call the differential compares is compared on a line the oracle answered: `compared.txt` lists it with
// the lines it was asked, and one of them is a recorded line, its built input `accepted` or an input `written` for it,
// each answered, or the `refusal` of a call `refused.txt` lists; any other refusal alone, `{}` refused among them,
// compares a refusal's wording and no behaviour.
export function askedUnanswered(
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
        return lines.some((one) => comparedKinds.has(one.kind))
            ? []
            : [`the differential compares ${call} on no line the oracle answered: ${repair}`];
    });
}

// value: the kinds of a line the oracle answered, on which a call's behaviour is compared, not only a refusal of it.
const answeredKinds: ReadonlySet<Kind> = new Set(['accepted', 'recorded', 'written']);

// invariant: a call the port declares stays owed while the differential compares it on refusals alone, since none of
// its behaviour is compared; once an answer of the oracle is compared for it, the line that owes it is stale.
export function owedAnswered(
    owed: ReadonlySet<string>,
    asked: ReadonlyMap<string, readonly Asking[]>,
): readonly string[] {
    return [...owed]
        .filter((call) => (asked.get(call) ?? []).some((one) => answeredKinds.has(one.kind)))
        .map(
            (call) =>
                `untranslated.txt owes ${call}, which the differential compares on an answer of the oracle: the line is stale`,
        );
}

const kinds: Readonly<Record<string, Kind>> = {
    accepted: 'accepted',
    held: 'held',
    recorded: 'recorded',
    'recorded-refusal': 'recorded-refusal',
    refusal: 'refusal',
    refused: 'refused',
    unaccepted: 'unaccepted',
    written: 'written',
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
        const asking = /^ {2}(?<kind>[a-z-]+) (?<line>.+)$/u.exec(line)?.groups;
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
