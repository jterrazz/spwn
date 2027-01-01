import type { Line } from '../../contract/documents.ts';

// value: how many lines a text shares, in order, with each start of another, one row held at a time.
function sharedWith(was: readonly string[], is: readonly string[]): readonly number[] {
    let row = Array.from({ length: is.length + 1 }, () => 0);
    for (const line of was) {
        const next = [0];
        for (const [to, now] of is.entries()) {
            next.push(
                line === now ? (row[to] ?? 0) + 1 : Math.max(next[to] ?? 0, row[to + 1] ?? 0),
            );
        }
        row = next;
    }
    return row;
}

// value: where the other text is cut so that the halves of this one share the most with its two sides.
function cutOf(was: readonly string[], is: readonly string[], half: number): number {
    const before = sharedWith(was.slice(0, half), is);
    const after = sharedWith(was.slice(half).toReversed(), is.toReversed());
    const both = before.map((shared, at) => shared + (after[is.length - at] ?? 0));
    const [most = 0] = both.toSorted((one, other) => other - one);
    return both.indexOf(most);
}

type Pair = readonly [at: number, to: number];

// invariant: the longest run of lines two texts share, each by its place in both, found with no more held than one row
// of the longer text: the lines they open and end with first, then each half of what is left.
function sharedOf(was: readonly string[], is: readonly string[], [at, to]: Pair): readonly Pair[] {
    const least = Math.min(was.length, is.length);
    let opens = 0;
    while (opens < least && was[opens] === is[opens]) {
        opens += 1;
    }
    let ends = 0;
    while (ends < least - opens && was.at(-1 - ends) === is.at(-1 - ends)) {
        ends += 1;
    }
    const first = Array.from({ length: opens }, (_none, one): Pair => [at + one, to + one]);
    const [wasEnd, isEnd] = [was.length - ends, is.length - ends];
    const last = Array.from({ length: ends }, (_none, one): Pair => [
        at + wasEnd + one,
        to + isEnd + one,
    ]);
    const [old, now] = [was.slice(opens, wasEnd), is.slice(opens, isEnd)];
    const from: Pair = [at + opens, to + opens];
    return [...first, ...between(old, now, from), ...last];
}

function between(was: readonly string[], is: readonly string[], [at, to]: Pair): readonly Pair[] {
    if (was.length === 0 || is.length === 0) {
        return [];
    }
    if (was.length === 1) {
        const found = is.indexOf(was[0] ?? '');
        return found === -1 ? [] : [[at, to + found]];
    }
    const half = Math.floor(was.length / 2);
    const cut = cutOf(was, is, half);
    return [
        ...sharedOf(was.slice(0, half), is.slice(0, cut), [at, to]),
        ...sharedOf(was.slice(half), is.slice(cut), [at + half, to + cut]),
    ];
}

// value: a run of lines dropped and of lines put in their place, each by its number, paired in order.
function paired(gone: readonly Line[], put: readonly Line[]): readonly Line[] {
    return Array.from({ length: Math.max(gone.length, put.length) }, (_none, at) => {
        const [before, after] = [gone[at], put[at]];
        return { ...before, ...after, line: after?.line ?? before?.line ?? 0 };
    });
}

// value: the lines that differ between two texts, and no line both hold.
export function linesOf(before: string, after: string): readonly Line[] {
    const [was, is] = [before.split('\n'), after.split('\n')];
    const lines: Line[] = [];
    let [from, into] = [0, 0];
    for (const [at, to] of [...sharedOf(was, is, [0, 0]), [was.length, is.length] as const]) {
        const [wasFrom, isFrom] = [from, into];
        const gone = was
            .slice(wasFrom, at)
            .map((text, one) => ({ line: wasFrom + one + 1, was: text }));
        const put = is.slice(isFrom, to).map((text, one) => ({ is: text, line: isFrom + one + 1 }));
        for (const line of paired(gone, put)) {
            lines.push(line);
        }
        [from, into] = [at + 1, to + 1];
    }
    return lines;
}
