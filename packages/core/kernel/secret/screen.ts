import { unassigned } from './assigned.ts';
import { ungiven } from './given.ts';
import { issuedSpans, replaced } from './issued.ts';
import type { Span } from './issued.ts';
import { bare, credentials, header, privateKey, query, run } from './shapes.ts';
import { marker } from './value.ts';
import { wordsOf } from './words.ts';

function bareSpans(text: string): readonly Span[] {
    const words = wordsOf(text);
    return [...text.matchAll(run)]
        .map((found): Span => [found.index, found.index + found[0].length])
        .filter((at) => bare(text, words, at));
}

// value: every token of a text by its shape alone, leftmost first, those that touch made one.
export function tokens(text: string): readonly Span[] {
    const spans: Span[] = [];
    for (const [start, end] of [...issuedSpans(text), ...bareSpans(text)].toSorted(
        (one, other) => one[0] - other[0],
    )) {
        const last = spans.at(-1);
        if (last !== undefined && start <= last[1]) {
            spans[spans.length - 1] = [last[0], Math.max(last[1], end)];
        } else {
            spans.push([start, end]);
        }
    }
    return spans;
}

function named(...found: unknown[]): string {
    const groups = found.at(-1);
    const words =
        typeof groups === 'object' && groups !== null && 'named' in groups ? groups.named : '';
    return `${typeof words === 'string' ? words : ''}${marker}`;
}

// invariant: each secret in outside words reads the marker, word by word; every other word is kept as given, and
// withheld says one was replaced. A text a tool or a cause wrote is screened before it crosses a contract.
export function screen(text: string): readonly [kept: string, withheld: boolean] {
    let words = text.replaceAll(privateKey, () => marker);
    words = words.replaceAll(header, named);
    words = credentials(words);
    words = words.replaceAll(query, named);
    words = unassigned(words);
    words = ungiven(words);
    words = replaced(words, issuedSpans(words));
    words = replaced(words, bareSpans(words));
    return [words, words !== text];
}

export function kept(text: string): string {
    return screen(text)[0];
}

// value: whether text holds a shape that names its issuer, which no fixture, frame or page may ever carry.
export function issued(text: string): boolean {
    return issuedSpans(text).length > 0;
}

// invariant: untrusted output can start only marked continuation lines and cannot move the terminal cursor.
export function inertOutput(output: string): string {
    if (output === '') {
        return '';
    }
    const safe = output.replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (letter) =>
        letter === '\n' ? '\n  | ' : String.raw`\u{${(letter.codePointAt(0) ?? 0).toString(16)}}`,
    );
    return `| ${safe}`;
}

type State = 'csi' | 'end' | 'escape' | 'intermediate' | 'string' | 'text';

function introducer(code: number): State {
    if (code === 0x5b) {
        return 'csi';
    }
    if ([0x50, 0x58, 0x5d, 0x5e, 0x5f].includes(code)) {
        return 'string';
    }
    return code >= 0x20 && code <= 0x2f ? 'intermediate' : 'text';
}

function inString(state: State, code: number): State {
    if (code === 7 || code === 0x9c || (state === 'end' && code === 0x5c)) {
        return 'text';
    }
    return code === 27 ? 'end' : 'string';
}

function c1(code: number): boolean {
    return code >= 0x80 && code <= 0x9f;
}

function next(state: State, code: number): State {
    if (state === 'string' || state === 'end') {
        return inString(state, code);
    }
    if (code === 27) {
        return 'escape';
    }
    if (c1(code)) {
        return introducer(code - 0x40);
    }
    if (state === 'escape') {
        return introducer(code);
    }
    if (state === 'csi' && code >= 0x20 && code <= 0x3f) {
        return 'csi';
    }
    return state === 'intermediate' && code >= 0x20 && code <= 0x2f ? 'intermediate' : 'text';
}

// invariant: the screening copy sees the same words through seven-bit and eight-bit terminal formatting.
// invariant: string controls end at BEL or ST. A line break never joins two lines into one word.
export function visible(raw: string): string {
    let state: State = 'text';
    let copy = '';
    for (const letter of raw.replaceAll('\r\n', '\n')) {
        const code = letter.codePointAt(0) ?? 0;
        if ([10, 11, 12, 13, 0x85, 0x20_28, 0x20_29].includes(code)) {
            copy += '\n';
            state = 'text';
            continue;
        }
        if (state === 'text' && code !== 27 && !c1(code)) {
            copy += letter;
        } else {
            state = next(state, code);
        }
    }
    return copy
        .normalize('NFKC')
        .replaceAll(/[\p{Zs}\t]/gu, ' ')
        .replaceAll(/\p{Cf}/gu, '');
}

// invariant: spaces can split a name and a removed format mark can be the only gap after Bearer.
// invariant: check compact names only in changed streams. Keep line boundaries and the raw data intact.
const compactQuery = new RegExp(query.source, 'iu');

function splitCredential(copy: string): boolean {
    const compact = copy.replaceAll(' ', '');
    return (
        compactQuery.test(compact) ||
        /authorization["']?[:=]["']?(?:bearer|basic|token)[^\n"',]/iu.test(compact)
    );
}

export const withheldOutput = 'Manager output withheld for safety.';

// invariant: machine names may already have converted Unicode spacing to ordinary spaces.
export function sensitiveMetadata(text: string): boolean {
    return managerText(text) !== text || splitCredential(text);
}

export function managerText(raw: string): string {
    const copy = visible(raw);
    const [safe, changed] = screen(raw);
    if (copy === raw) {
        return safe;
    }
    const [, sensitive] = screen(copy);
    return sensitive || changed || splitCredential(copy) ? withheldOutput : raw;
}
