import type { Span } from './issued.ts';
import { replaced } from './issued.ts';
import { tokens } from './screen.ts';

// value: the first word of a line as a token would go on in it, and a plain word of a sentence, which no token ends in.
const start = /^[A-Za-z0-9_+/=.-]+/u;
const plain = /^[A-Z]?[a-z]{0,14}$/u;

type Piece = { readonly at: number; readonly text: string };

// value: how the lines of an answer are read: those that begin what no line before them goes on in, and those no one is
// told, which are left as they are.
type Reading = {
    readonly begins: (line: string) => boolean;
    readonly untold: (line: string) => boolean;
};

function goesOn(line: string): boolean {
    const word = start.exec(line)?.[0] ?? '';
    return /[A-Za-z0-9]/u.test(word) && (word === line || !plain.test(word));
}

// value: the parts of a token that lie in each piece of one text cut into them, for the tokens a cut runs through.
function cutSpans(pieces: readonly string[]): readonly (readonly Span[])[] {
    const spans = tokens(pieces.join(''));
    let from = 0;
    let first = 0;
    return pieces.map((piece) => {
        const end = from + piece.length;
        while ((spans[first]?.[1] ?? Infinity) <= from) {
            first += 1;
        }
        const mine: Span[] = [];
        for (let at = first; (spans[at]?.[0] ?? Infinity) < end; at += 1) {
            const [opens, ends] = spans[at] ?? [0, 0];
            if (opens < from || ends > end) {
                mine.push([Math.max(opens, from) - from, Math.min(ends, end) - from]);
            }
        }
        from = end;
        return mine;
    });
}

// invariant: a token broken over lines is withheld on each of them, though its parts alone are too short to be one. A
// line that opens with a plain word of a sentence goes on from none; `before` is what came before the text, read for a
// token it ends in and never told.
export function rejoined(text: string, before: string, { begins, untold }: Reading): string {
    const lines = [before.slice(before.lastIndexOf('\n') + 1), ...text.split('\n')];
    const told = [...lines];
    let chain: Piece[] = [];
    const close = (): void => {
        for (const [index, spans] of cutSpans(chain.map((piece) => piece.text)).entries()) {
            const { at, text: piece } = chain[index] ?? { at: 0, text: '' };
            if (spans.length > 0 && !untold(piece)) {
                told[at] = replaced(piece, spans);
            }
        }
        chain = [];
    };
    for (const [at, line] of lines.entries()) {
        const piece = line.trim();
        if (piece === '' || begins(piece) || !goesOn(piece)) {
            close();
        }
        chain.push({ at, text: piece });
    }
    close();
    return told.slice(1).join('\n');
}
