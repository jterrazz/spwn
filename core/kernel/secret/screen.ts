import { issuedSpans, replaced } from './issued.ts';
import { bare, credentials, header, privateKey, query, run } from './shapes.ts';
import { marker } from './value.ts';
import { wordsOf } from './words.ts';

function bareRuns(text: string): string {
    const words = wordsOf(text);
    const spans = [...text.matchAll(run)]
        .map((found) => [found.index, found.index + found[0].length] as const)
        .filter((at) => bare(text, words, at));
    return replaced(text, spans);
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
    words = replaced(words, issuedSpans(words));
    words = bareRuns(words);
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
