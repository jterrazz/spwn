import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { oracleFile } from '../../__setup__/oracle.ts';
import { document, field } from './differential.ts';

// value: the file the desktop replays the engine from, which the oracle's `app/specs/recorded_test.go` writes and pins:
// one line of the desktop each, as it asks it, beside the line the Go engine wrote back.
export const recording = 'app/desktop/specs/pages/engine.json';

// value: the oracle's test that writes the recording, and how it names the file and lists each call it asks.
const recorder = oracleFile('app/specs/recorded_test.go');
const recordingOf = /^const recording = "(?<path>[^"]+)"$/mu;
const askingOf = /^\t\{call: "(?<call>[a-z-]+\.[a-z-]+)"/gmu;

// value: one recorded line: the call it asks, the line as the desktop asks it, and the oracle's answer as the recording
// keeps it, its insignificant spaces left out.
export type Recorded = { readonly asked: string; readonly call: string; readonly told: string };

type Walked = { readonly character: string; readonly depth: number; readonly inside: boolean };

// value: each character of a JSON text with the depth of the documents and lists around it and whether it is inside a
// string, a string's own quotes counted inside.
function walked(text: string): readonly Walked[] {
    const found: Walked[] = [];
    let depth = 0;
    let inside = false;
    let escaped = false;
    for (const character of text) {
        if (inside) {
            found.push({ character, depth, inside });
            if (escaped) {
                escaped = false;
            } else if (character === '\\') {
                escaped = true;
            } else if (character === '"') {
                inside = false;
            }
        } else if (character === '"') {
            inside = true;
            found.push({ character, depth, inside });
        } else {
            depth -= character === '}' || character === ']' ? 1 : 0;
            found.push({ character, depth, inside });
            depth += character === '{' || character === '[' ? 1 : 0;
        }
    }
    return found;
}

// invariant: a JSON text written again without a space outside its strings, each byte of a string kept as written:
// the recording is Go's indented form of what its engine wrote on one line.
export function compact(text: string): string {
    return walked(text)
        .filter((one) => one.inside || !/\s/u.test(one.character))
        .map((one) => one.character)
        .join('');
}

// value: the text of each value a JSON text holds at the depth given, split at its commas, as the file writes it.
function parts(text: string, depth: number): readonly string[] {
    const found: string[] = [];
    let part = '';
    for (const one of walked(text)) {
        if (one.depth < depth) {
            if (part !== '') {
                found.push(part);
            }
            part = '';
        } else if (one.depth === depth && !one.inside && one.character === ',') {
            found.push(part);
            part = '';
        } else {
            part += one.character;
        }
    }
    return found;
}

// value: the text of the value under the key `told` of one recorded document, as the file writes it: the recording's own
// bytes, never the value read and written again.
function toldText(entry: string): string {
    const told = parts(entry, 1).find((one) => one.startsWith('"told":'));
    return told === undefined ? '' : told.slice('"told":'.length);
}

export function isDocument(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// invariant: the recorded lines are the recording the oracle's test writes, read whole or refused: the test names this
// very file, and the file holds one line for each call the test asks, in the order it asks them. Each line is asked as
// the desktop asks it, its fields in the order recorded, and told as the file keeps the oracle's answer.
export function recordings(root: string): {
    readonly lines: readonly Recorded[];
    readonly refused: readonly string[];
} {
    const test = join(root, recorder);
    const file = join(root, recording);
    if (!existsSync(test) || !existsSync(file)) {
        return { lines: [], refused: [`${recorder} or ${recording} is not in the tree`] };
    }
    const source = readFileSync(test, 'utf8');
    const lines = parts(compact(readFileSync(file, 'utf8')), 1).flatMap((entry) => {
        const read = document(entry);
        const call = field(read, 'call');
        if (typeof call !== 'string' || !isDocument(read)) {
            return [];
        }
        const asked = Object.fromEntries(Object.entries(read).filter(([key]) => key !== 'told'));
        return [{ asked: JSON.stringify(asked), call, told: toldText(entry) }];
    });
    const named = recordingOf.exec(source)?.groups?.path;
    const asks = [...source.matchAll(askingOf)].map((one) => one.groups?.call ?? '');
    const order = lines.map((one) => one.call);
    return {
        lines,
        refused: [
            ...(named === recording
                ? []
                : [`${recorder} writes ${named ?? 'no file'}, not ${recording}`]),
            ...(asks.join(' ') === order.join(' ')
                ? []
                : [
                      `${recording} holds ${String(order.length)} lines of ${order.join(', ')}, where ${recorder} asks ${String(asks.length)}: ${asks.join(', ')}`,
                  ]),
        ],
    };
}
