import type { Span } from './issued.ts';
import { replaced } from './issued.ts';
import { tokens } from './screen.ts';
import { wordsOf } from './words.ts';

// value: the first word of a line as a token would go on in it, and a plain word of a sentence, which no token ends in.
const start = /^[A-Za-z0-9_+/=.-]+/u;
const plain = /^[A-Z]?[a-z]{0,14}$/u;

// value: what no token is made of: a checksum, an integrity, and the parts of a package's name and version, each short
// and with two runs of digits at most.
const sum = /^(?:[0-9a-f]{32}|[0-9a-f]{40}|[0-9a-f]{64}|[0-9a-f]{96}|[0-9a-f]{128})$/u;
const integrity = /^sha(?:1|256|384|512)-/u;
const between = /[-_.+~@/]+/u;
const part = /^[A-Z]?[a-z]*\d*[a-z]*\d*$/u;
const partMost = 19;
const wordEdge = /[\s"'`([{<,;=:]/u;

// value: a line in its three parts: the marks of a quote it starts with, its words, and the backslash it goes on after.
const marked = /^(?<opens>(?:[>|]\s*)*)(?<text>.*?)(?<ends>\\?)$/u;

type Piece = {
    readonly at: number;
    readonly ends: string;
    readonly line: string;
    readonly opens: string;
    readonly text: string;
};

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

function pieceOf(given: string, at: number): Piece {
    const line = given.trim();
    const { ends = '', opens = '', text = '' } = marked.exec(line)?.groups ?? {};
    return { at, ends, line, opens, text };
}

function isPackage(word: string): boolean {
    return word
        .split(between)
        .every((one) => one !== '' && one.length <= partMost && part.test(one));
}

function ordinary(word: string): boolean {
    const path = !word.startsWith('//') && wordsOf(word).path(0);
    return path || sum.test(word) || integrity.test(word) || isPackage(word);
}

// invariant: two lines are apart when the word that ends one and the word that starts the other are both ordinary: a
// list of packages, of paths or of checksums is told. A token's own part beside one keeps them together.
function apart(last: Piece, next: Piece): boolean {
    const ending = last.text.split(wordEdge).at(-1) ?? '';
    const starting = next.text.split(wordEdge, 1)[0] ?? '';
    return ordinary(ending) && ordinary(starting);
}

// value: whether a token may run from one line into the next. A backslash right after a letter says the line goes on.
function follows(last: Piece, next: Piece): boolean {
    if (next.text === '' || apart(last, next)) {
        return false;
    }
    return last.ends !== '' || goesOn(next.text);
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
// line that opens with a plain word of a sentence goes on from none, unless a backslash ends the line before it.
// `before` is what came before the text, read for a token it ends in and never told.
export function rejoined(text: string, before: string, { begins, untold }: Reading): string {
    const lines = [before.slice(before.lastIndexOf('\n') + 1), ...text.split('\n')];
    const told = [...lines];
    let chain: Piece[] = [];
    const close = (): void => {
        for (const [index, spans] of cutSpans(chain.map((piece) => piece.text)).entries()) {
            const piece = chain[index];
            if (piece !== undefined && spans.length > 0 && !untold(piece.line)) {
                told[piece.at] = `${piece.opens}${replaced(piece.text, spans)}${piece.ends}`;
            }
        }
        chain = [];
    };
    for (const [at, line] of lines.entries()) {
        const piece = pieceOf(line, at);
        const last = chain.at(-1);
        if (last !== undefined && (begins(piece.line) || !follows(last, piece))) {
            close();
        }
        chain.push(piece);
    }
    close();
    return told.slice(1).join('\n');
}
