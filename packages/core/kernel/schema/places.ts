import type { Node } from './node.ts';
import { takeComments } from './nodes.ts';
import { scanOf } from './scan.ts';
import type { Mark, Style, Token, TokenKind } from './scan.ts';
import { peekToken, skipToken } from './tokens.ts';
import { largest } from './tree.ts';

const openers = new Set<TokenKind>([
    'block-mapping-start',
    'block-sequence-start',
    'flow-mapping-start',
    'flow-sequence-start',
]);
const closers = new Set<TokenKind>(['block-end', 'flow-mapping-end', 'flow-sequence-end']);
const breaks = new Set(['\n', '\r', '\u0085', '\u2028', '\u2029']);

// invariant: thrown where a text has no place that can be changed without touching its neighbours; `line` is where a
// person finds it, counted from 1.
export class ByHandError extends Error {
    override readonly name = 'ByHandError';
    readonly line: number;

    constructor(line: number, says: string) {
        super(says);
        this.line = line;
    }
}

// value: a text that reads cleanly, by characters as the reader counts them, with its tokens and where the token of
// each scalar and of each collection stands.
export type Places = {
    readonly characters: readonly string[];
    readonly collections: ReadonlyMap<number, number>;
    readonly scalars: ReadonlyMap<number, number>;
    readonly tokens: readonly Token[];
};

// value: characters taken away between two places, and what is written there instead.
export type Edit = { readonly from: number; readonly put: string; readonly to: number };

// value: the end of a line: where its break stands, the break itself, and where the next line begins. The last line of
// a text may have no break.
export type LineEnd = { readonly at: number; readonly eol: string; readonly next: number };

function keyOf(line: number, column: number): number {
    return line * (largest + 1) + column;
}

// invariant: the comments before a token are let go with it, as the parser does: kept, they would be copied again at
// each one, and the time would grow with the square of their number.
export function placesOf(text: string): Places {
    const p = scanOf(new TextEncoder().encode(text));
    const tokens: Token[] = [];
    const collections = new Map<number, number>();
    const scalars = new Map<number, number>();
    for (let token = peekToken(p); token.kind !== 'stream-end'; token = peekToken(p)) {
        const at = keyOf(token.start.line + 1, token.start.column + 1);
        if (token.kind === 'scalar') {
            scalars.set(at, tokens.length);
        } else if (
            openers.has(token.kind) ||
            (token.kind === 'block-entry' && !collections.has(at))
        ) {
            collections.set(at, tokens.length);
        }
        tokens.push(token);
        takeComments(p);
        skipToken(p);
    }
    return { characters: Array.from(text), collections, scalars, tokens };
}

export function tokenAt(places: Places, at: number, line: number): Token {
    const token = places.tokens[at];
    if (token === undefined) {
        throw new ByHandError(line, 'its place in the text is not found');
    }
    return token;
}

export function scalarAt(places: Places, node: Node): number | undefined {
    return places.scalars.get(keyOf(node.line, node.column));
}

export function collectionAt(places: Places, node: Node): number | undefined {
    return places.collections.get(keyOf(node.line, node.column));
}

// value: the token a node begins with; a node nobody wrote, or one behind a tag, has none.
export function beginning(places: Places, node: Node): number {
    const at = node.items.length > 0 ? undefined : scalarAt(places, node);
    const found = at ?? collectionAt(places, node);
    if (found === undefined) {
        throw new ByHandError(node.line, 'it is written in a shape Spwn does not change');
    }
    return found;
}

// value: the token that closes the collection opened at a place.
export function closing(places: Places, opened: number): number {
    let depth = 0;
    for (let at = opened; at < places.tokens.length; at++) {
        const kind = places.tokens[at]?.kind;
        if (kind !== undefined && openers.has(kind)) {
            depth++;
        } else if (kind !== undefined && closers.has(kind)) {
            depth--;
        }
        if (depth === 0) {
            return at;
        }
    }
    return places.tokens.length - 1;
}

// value: the last token written for what begins at a place: the end of an indented block is written by nobody.
export function lastOf(places: Places, begun: number): number {
    let at = closing(places, begun);
    while (at > begun && places.tokens[at]?.kind === 'block-end') {
        at--;
    }
    return at;
}

export function between(places: Places, from: number, to: number): string {
    return places.characters.slice(from, to).join('');
}

function breakAt(places: Places, at: number): string {
    const character = places.characters[at] ?? '';
    return character === '\r' && places.characters[at + 1] === '\n' ? '\r\n' : character;
}

// value: the end of the line a token ends on, past its blanks and its comment. A text written under `|` or `>` ends
// where the next line begins.
export function lineEnd(places: Places, mark: Mark): LineEnd {
    const { characters } = places;
    if (mark.column === 0 && mark.index > 0) {
        return { at: mark.index, eol: firstBreak(places), next: mark.index };
    }
    let at = mark.index;
    while (characters[at] === ' ' || characters[at] === '\t') {
        at++;
    }
    const first = characters[at];
    if (first !== undefined && first !== '#' && !breaks.has(first)) {
        throw new ByHandError(mark.line + 1, 'something else is written on the same line');
    }
    return endFrom(places, at);
}

function endFrom(places: Places, from: number): LineEnd {
    let at = from;
    while (at < places.characters.length && !breaks.has(places.characters[at] ?? '')) {
        at++;
    }
    const eol = breakAt(places, at);
    return { at, eol, next: at + eol.length };
}

// invariant: a comment indented deeper than the dash of an item or than the keys of a map, below the last line of it,
// is written for it: the second line of the comment beside it, or a note under it. This is the end of the last one.
export function ownEnd(places: Places, end: LineEnd, column: number, line: number): LineEnd {
    let [own, from, strayed] = [end, end.next, false];
    while (from < places.characters.length) {
        const here = endFrom(places, from);
        const written = between(places, from, here.at);
        const said = written.trimStart();
        if (said !== '' && !said.startsWith('#')) {
            break;
        }
        const lead = written.slice(0, written.length - said.length);
        const deeper = lead.length > column || lead.includes('\t');
        if (said !== '' && deeper && strayed) {
            throw new ByHandError(line, 'whose comment stands below it is not certain');
        }
        if (said !== '') {
            own = deeper ? here : own;
            strayed ||= !deeper;
        }
        from = here.next;
    }
    return own;
}

export function firstBreak(places: Places): string {
    const at = places.characters.findIndex((one) => breaks.has(one));
    return at === -1 ? '\n' : breakAt(places, at);
}

// value: where the line of a token begins, when nothing but spaces stands before the token.
export function lineStart(places: Places, token: Token): number {
    const from = token.start.index - token.start.column;
    if (between(places, from, token.start.index).trimStart() !== '') {
        throw new ByHandError(token.start.line + 1, 'something else is written on the same line');
    }
    return from;
}

// value: whether a line of its own between two tokens is a comment.
export function commentedBetween(places: Places, first: number, last: number): boolean {
    for (let at = first; at < last; at++) {
        const from = places.tokens[at]?.end.index ?? 0;
        const gap = places.characters.slice(from, places.tokens[at + 1]?.start.index);
        const broken = gap.findIndex((one) => breaks.has(one));
        if (broken !== -1 && gap.includes('#', broken)) {
            return true;
        }
    }
    return false;
}

// value: where the last line that says something ends, going back from the start of a line.
export function withoutBlanks(places: Places, next: number): number {
    const { characters } = places;
    let [at, kept] = [next, next];
    while (at > 0 && /\s/u.test(characters[at - 1] ?? '')) {
        at--;
        if (breaks.has(characters[at] ?? '')) {
            kept = at + breakAt(places, at).length;
        }
    }
    return kept;
}

export function styleOf(places: Places, node: Node | null): Style {
    const at = node === null ? undefined : scalarAt(places, node);
    return (at === undefined ? undefined : places.tokens[at]?.style) ?? 'plain';
}

// value: lines written right after the one that ends; a text with no last line break still has none.
export function lineAfter(places: Places, end: LineEnd, line: string): Edit {
    const eol = end.eol === '' ? firstBreak(places) : end.eol;
    const put = end.next === end.at && end.eol === '' ? eol + line : line + eol;
    return { from: end.next, put, to: end.next };
}

// value: lines written at the end of the text. A comment that ends the text is kept apart by an empty line, so it never
// reads as the comment of what is added.
export function atEnd(places: Places, lines: readonly string[]): Edit {
    const { characters } = places;
    const eol = firstBreak(places);
    const size = characters.length;
    const broken = breaks.has(characters[size - 1] ?? '');
    let end = size;
    if (broken) {
        end -= characters[size - 2] === '\r' && characters[size - 1] === '\n' ? 2 : 1;
    }
    const before = characters.findLastIndex((one, at) => at < end && breaks.has(one));
    const commented = between(places, before + 1, end)
        .trimStart()
        .startsWith('#');
    const put = [...(commented ? [''] : []), ...lines].join(eol);
    return { from: size, put: broken ? put + eol : eol + put, to: size };
}

export function edited(places: Places, edits: readonly Edit[]): string {
    const parts: string[] = [];
    let at = 0;
    for (const edit of edits.toSorted((a, b) => a.from - b.from)) {
        parts.push(between(places, at, edit.from), edit.put);
        at = edit.to;
    }
    return parts.join('') + between(places, at, places.characters.length);
}
