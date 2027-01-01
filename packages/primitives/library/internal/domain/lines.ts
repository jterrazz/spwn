import type { Line } from '../../contract/documents.ts';

// value: the length of the longest run of lines two texts share from each pair of places on.
function sharedOf(was: readonly string[], is: readonly string[]): readonly (readonly number[])[] {
    const shared: number[][] = Array.from({ length: was.length + 1 }, () => []);
    for (let at = was.length; at >= 0; at -= 1) {
        for (let to = is.length; to >= 0; to -= 1) {
            const row = shared[at] ?? [];
            const below = shared[at + 1] ?? [];
            row[to] =
                at === was.length || to === is.length
                    ? 0
                    : was[at] === is[to]
                      ? (below[to + 1] ?? 0) + 1
                      : Math.max(below[to] ?? 0, row[to + 1] ?? 0);
        }
    }
    return shared;
}

// value: a run of lines dropped and of lines put in their place, each by its number, paired in order.
function paired(gone: readonly Line[], put: readonly Line[]): readonly Line[] {
    return Array.from({ length: Math.max(gone.length, put.length) }, (_none, at) => {
        const [before, after] = [gone[at], put[at]];
        return { ...before, ...after, line: after?.line ?? before?.line ?? 0 };
    });
}

// value: whether the next step drops the line of the old text, when the two lines differ.
function drops(
    shared: readonly (readonly number[])[],
    [at, to]: readonly [number, number],
    { now, old }: { readonly now: string | undefined; readonly old: string | undefined },
): boolean {
    const [gone, put] = [shared[at + 1]?.[to] ?? 0, shared[at]?.[to + 1] ?? 0];
    return now === undefined || (old !== undefined && gone >= put);
}

// value: the lines that differ between two texts, and no line both hold.
export function linesOf(before: string, after: string): readonly Line[] {
    const [was, is] = [before.split('\n'), after.split('\n')];
    const shared = sharedOf(was, is);
    const lines: Line[] = [];
    let [gone, put]: [Line[], Line[]] = [[], []];
    let [at, to] = [0, 0];
    while (at < was.length || to < is.length) {
        const [old, now] = [was[at], is[to]];
        if (old !== undefined && old === now) {
            lines.push(...paired(gone, put));
            [gone, put] = [[], []];
            at += 1;
            to += 1;
        } else if (drops(shared, [at, to], { now, old })) {
            gone.push({ line: at + 1, was: old ?? '' });
            at += 1;
        } else {
            put.push({ is: now ?? '', line: to + 1 });
            to += 1;
        }
    }
    return [...lines, ...paired(gone, put)];
}
