import type { Span } from './issued.ts';

// value: the characters a word of a path from a root starts after.
const wordEdges = ' \t\r\n"\'`([{<,;=:';

// value: the words of one text, read once: the bounds of the word that holds a place, whether that word is a path from
// a root, and where its first `?` or `#` lies (-1 for none).
export type Words = {
    readonly bounds: (at: number) => Span;
    readonly mark: (at: number) => number;
    readonly path: (at: number) => boolean;
};

function edgesOf(text: string): readonly number[] {
    const edges: number[] = [];
    for (let at = 0; at < text.length; at += 1) {
        if (wordEdges.includes(text.charAt(at))) {
            edges.push(at);
        }
    }
    return edges;
}

// value: the place in `edges` of the first edge at or after `from`, or the count of edges when none is.
function firstFrom(edges: readonly number[], from: number): number {
    let low = 0;
    let high = edges.length;
    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if ((edges[middle] ?? 0) < from) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }
    return low;
}

function containsAny(text: string, chars: string): boolean {
    return chars.split('').some((letter) => text.includes(letter));
}

// invariant: a path from a root is a word that starts at `/` or `~` (not after a `:`, as in a URL's `://`, except a
// `file:` URL's) and holds two segments and more of a path's characters, so a base64 secret that starts at a `/` is
// no path.
function isPath(text: string, [start, end]: Span): boolean {
    const word = text.slice(start, end);
    if (!word.startsWith('/') && !word.startsWith('~')) {
        return false;
    }
    if (
        start > 0 &&
        text.charAt(start - 1) === ':' &&
        !(start >= 5 && text.startsWith('file:', start - 5))
    ) {
        return false;
    }
    if (containsAny(word, '+=')) {
        return false;
    }
    return word.split('/').filter((segment) => segment !== '').length >= 2;
}

function markIn(text: string, [start, end]: Span): number {
    for (let at = start; at < end; at += 1) {
        if (text.charAt(at) === '?' || text.charAt(at) === '#') {
            return at;
        }
    }
    return -1;
}

// invariant: each word is bounded by a search among the text's edges, found once, and judged once, whatever number of
// runs, segments and UUIDs are read in it, so the screen stays linear in a text of one long word.
export function wordsOf(text: string): Words {
    const edges = edgesOf(text);
    const paths = new Map<number, boolean>();
    const marks = new Map<number, number>();
    const bounds = (at: number): Span => {
        const next = firstFrom(edges, at);
        const start = next === 0 ? 0 : (edges[next - 1] ?? -1) + 1;
        return [start, edges[firstFrom(edges, start)] ?? text.length];
    };
    return {
        bounds,
        mark: (at) => {
            const word = bounds(at);
            const known = marks.get(word[0]) ?? markIn(text, word);
            marks.set(word[0], known);
            return known;
        },
        path: (at) => {
            const word = bounds(at);
            const known = paths.get(word[0]) ?? isPath(text, word);
            paths.set(word[0], known);
            return known;
        },
    };
}
