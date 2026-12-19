import { document } from './differential.ts';
import { isDocument } from './recordings.ts';

// value: the file of lines written by hand for a call whose built input the oracle refuses, one line each, kept beside
// the ledgers of the port.
export const acceptedFile = 'specs/port/accepted.txt';

// value: the file of the calls no empty home accepts, compared on their refusal: each line the line asked, the code the
// oracle refuses it with, and why no empty home accepts it.
export const refusedFile = 'specs/port/refused.txt';

// value: the marks a line written by hand carries beside its input, as the oracle's wire names them (its command's
// `asked`): the word typed after `--confirm`, the yes, and the plan asked instead of the act.
const marks = /(?<marks>(?: typed=\S+| confirmed| planned)*)$/u;

// value: a line written by hand: `<call> <input as a JSON document>`, then ` typed=<word>`, ` confirmed` or
// ` planned`, which the line carries beside its input; the line as both engines are asked it, or nothing when it is
// none.
export function writtenLine(
    text: string,
): undefined | { readonly call: string; readonly line: string } {
    const cut = text.indexOf(' ');
    const call = text.slice(0, Math.max(0, cut));
    const rest = text.slice(cut + 1);
    const marked = marks.exec(rest)?.groups?.marks ?? '';
    const input = document(rest.slice(0, rest.length - marked.length));
    if (cut === -1 || !/^[a-z-]+\.[a-z-]+$/u.test(call) || !isDocument(input)) {
        return undefined;
    }
    const typed = /typed=(?<word>\S+)/u.exec(marked)?.groups?.word;
    return {
        call,
        line: JSON.stringify({
            call,
            input,
            ...(marked.includes(' confirmed') ? { confirmed: true } : {}),
            ...(typed === undefined ? {} : { typed }),
            ...(marked.includes(' planned') ? { planned: true } : {}),
        }),
    };
}

// invariant: `accepted.txt` is read whole or refused: each line a written line.
export function writtenInputs(text: string): {
    readonly lines: ReadonlyMap<string, readonly string[]>;
    readonly refused: readonly string[];
} {
    const lines = new Map<string, string[]>();
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        const read = line === '' ? undefined : writtenLine(line);
        if (line !== '' && read === undefined) {
            refused.push(
                `accepted.txt:${String(index + 1)}: \`${line}\` is no \`<call> <input as a JSON document>\`, then \` typed=<word>\`, \` confirmed\` or \` planned\``,
            );
        } else if (read !== undefined) {
            lines.set(read.call, [...(lines.get(read.call) ?? []), read.line]);
        }
    }
    return { lines, refused };
}

// value: a line of `refused.txt` read: its call, the line asked and the code the oracle refuses it with.
export type Refusal = { readonly call: string; readonly code: string; readonly line: string };

// invariant: `refused.txt` is read whole or refused: each line a written line, ` | `, the code of the failure expected,
// ` | `, and why no empty home accepts it.
export function refusedCalls(text: string): {
    readonly calls: ReadonlyMap<string, readonly Refusal[]>;
    readonly refused: readonly string[];
} {
    const calls = new Map<string, Refusal[]>();
    const refused: string[] = [];
    for (const [index, line] of text.split('\n').entries()) {
        const [asked = '', code = '', why = ''] = line.split(' | ');
        const read = writtenLine(asked);
        if (line === '') {
            continue;
        }
        if (read === undefined || !/^[a-z-]+\.[a-z-]+$/u.test(code) || why.trim() === '') {
            refused.push(
                `refused.txt:${String(index + 1)}: \`${line}\` is no \`<call> <input> | <code> | <why>\``,
            );
        } else {
            calls.set(read.call, [
                ...(calls.get(read.call) ?? []),
                { call: read.call, code, line: read.line },
            ]);
        }
    }
    return { calls, refused };
}
