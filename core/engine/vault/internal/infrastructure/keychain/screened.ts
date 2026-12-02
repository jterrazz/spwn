import { kept } from '../../../../../kernel/secret/screen.ts';
import { marker } from '../../../../../kernel/secret/value.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: what splits what a tool said into words, as the screen reads it.
const between = /[ \t\r\n"'`:,;()<>[\]{}]+/u;

// value: the shortest word of what a tool said that is withheld as a piece of the value.
const shortest = 4;

function holds(plain: Uint8Array, word: Uint8Array): boolean {
    for (let at = 0; at + word.length <= plain.length; at += 1) {
        if (word.every((byte, offset) => plain[at + offset] === byte)) {
            return true;
        }
    }
    return false;
}

// invariant: a tool that split the line it was told says the value in pieces, so when the value was told, every
// word of what it said that is a piece of the value as told, or of the value in clear, is withheld with it.
export function screened(said: string, plain: Uint8Array, told: string): string {
    let words = said;
    if (told !== '') {
        words = words.replaceAll(told, marker);
    }
    if (plain.length > 0) {
        words = words.replaceAll(decoder.decode(plain), marker);
    }
    if (told !== '' || plain.length > 0) {
        for (const word of words.split(between)) {
            const bytes = encoder.encode(word);
            if (bytes.length >= shortest && (told.includes(word) || holds(plain, bytes))) {
                words = words.replaceAll(word, marker);
            }
        }
    }
    return kept(words);
}

// value: the words of a failure as its message says them.
function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// invariant: never chained, as Go's `errors.New`: a cause prints whole, with what the program was told.
export function unchained(error: unknown, plain: Uint8Array, told: string): Error {
    return new Error(screened(wordsOf(error), plain, told));
}
