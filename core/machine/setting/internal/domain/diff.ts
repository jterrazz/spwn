// value: the ways a line of a diff is drawn: kept as both have it, gone from the first, or come in the second.
export type Op = ' ' | '+' | '-';

export const same: Op = ' ';
export const gone: Op = '-';
export const come: Op = '+';

// value: one line of a diff.
export type Line = { readonly op: Op; readonly text: string };

function lines(text: string): readonly string[] {
    if (text === '') {
        return [];
    }
    return (text.endsWith('\n') ? text.slice(0, -1) : text).split('\n');
}

function longestOf(a: readonly string[], b: readonly string[]): readonly Int32Array[] {
    const longest = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i -= 1) {
        const row = longest[i] ?? new Int32Array(0);
        const next = longest[i + 1] ?? new Int32Array(0);
        for (let j = b.length - 1; j >= 0; j -= 1) {
            row[j] =
                a[i] === b[j] ? (next[j + 1] ?? 0) + 1 : Math.max(next[j] ?? 0, row[j + 1] ?? 0);
        }
    }
    return longest;
}

// invariant: the script of the full table of the longest common lines: of the lines both keep, the ones kept are the
// earliest of the first text, and at each change the lines gone come before the lines that come.
export function table(a: readonly string[], b: readonly string[]): readonly Line[] {
    const longest = longestOf(a, b);
    const script: Line[] = [];
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
        const op = opAt(longest, [a, i], [b, j]);
        script.push({ op, text: op === come ? (b[j] ?? '') : (a[i] ?? '') });
        i += op === come ? 0 : 1;
        j += op === gone ? 0 : 1;
    }
    return script;
}

// value: the next line of the script at a line of each text: kept when both hold it, else gone while the table keeps
// as many lines without it, else come.
function opAt(
    longest: readonly Int32Array[],
    [a, i]: readonly [readonly string[], number],
    [b, j]: readonly [readonly string[], number],
): Op {
    if (i < a.length && j < b.length && a[i] === b[j]) {
        return same;
    }
    const without = (longest[i + 1]?.[j] ?? 0) >= (longest[i]?.[j + 1] ?? 0);
    return j === b.length || (i < a.length && without) ? gone : come;
}

// invariant: the diff of two texts, line by line, is the shortest script that turns the first into the second, its
// lines gone drawn before the lines that come in their place. The lines both texts open and end with are kept without
// a table: a one-line edit of a long file costs no table, and the script keeps as many lines as the full table does.
export function diff(from: string, to: string): readonly Line[] {
    const a = lines(from);
    const b = lines(to);
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) {
        head += 1;
    }
    let tail = 0;
    while (
        tail < a.length - head &&
        tail < b.length - head &&
        a[a.length - 1 - tail] === b[b.length - 1 - tail]
    ) {
        tail += 1;
    }
    return [
        ...a.slice(0, head).map((text) => ({ op: same, text })),
        ...table(a.slice(head, a.length - tail), b.slice(head, b.length - tail)),
        ...a.slice(a.length - tail).map((text) => ({ op: same, text })),
    ];
}

// invariant: the reversed diff is the same diff drawn the other way: each line gone comes, each line come is gone, and
// at each change the lines gone are drawn first.
export function reversed(script: readonly Line[]): readonly Line[] {
    const out: Line[] = [];
    let change: Line[] = [];
    let back: Line[] = [];
    for (const line of [...script, undefined]) {
        if (line === undefined || line.op === same) {
            out.push(...change, ...back);
            change = [];
            back = [];
            if (line !== undefined) {
                out.push(line);
            }
        } else if (line.op === gone) {
            back.push({ op: come, text: line.text });
        } else {
            change.push({ op: gone, text: line.text });
        }
    }
    return out;
}

// value: the diff as a person reads it, one line each, its sign first.
export function drawn(script: readonly Line[]): string {
    return script.map((line) => `${line.op}${line.text}\n`).join('');
}
