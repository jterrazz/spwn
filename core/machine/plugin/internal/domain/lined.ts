import { kept } from '../../../../kernel/secret/screen.ts';

// value: the most cells a table of two texts' lines may hold: past it the lines between what both texts open and end
// with are drawn all gone, then all come, which is still the whole change.
const most = 4_000_000;

// value: a text cut in its lines, each with its line end, so a last line that has none is another line than the same
// one with it.
function cut(text: string): readonly string[] {
    const lines = text
        .split('\n')
        .map((line, at, all) => (at < all.length - 1 ? `${line}\n` : line));
    return lines.at(-1) === '' ? lines.slice(0, -1) : lines;
}

// value: whether a letter is one a terminal obeys or a reader takes for a line end: a control letter of either set,
// the tab left out, a line or paragraph separator, or a control that turns the order a line's letters are drawn in.
function obeyed(code: number): boolean {
    return (
        code !== 9 &&
        (code < 32 ||
            (code >= 127 && code < 160) ||
            code === 0x20_28 ||
            code === 0x20_29 ||
            (code >= 0x20_2a && code <= 0x20_2e) ||
            (code >= 0x20_66 && code <= 0x20_69))
    );
}

// invariant: a line is drawn as a person reads it and never as a terminal obeys it: a control letter other than a
// tab, a line or paragraph separator and a control of the order of letters (U+202A-202E, U+2066-2069) is drawn by
// its code, and a line with no line end says so.
function drawn(sign: string, line: string): string {
    const text = line.endsWith('\n') ? line.slice(0, -1) : `${line} \\ no line end`;
    let said = sign;
    for (let at = 0; at < text.length; at += 1) {
        const code = text.codePointAt(at) ?? 0;
        said += obeyed(code) ? `\\x${code.toString(16).padStart(2, '0')}` : text.charAt(at);
    }
    return said;
}

function common(a: readonly string[], b: readonly string[]): readonly Int32Array[] {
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

// value: whether the line drawn next, of two the texts do not share, is one that goes.
function goes(
    longest: readonly Int32Array[],
    [i, some]: readonly [number, boolean],
    [j, more]: readonly [number, boolean],
): boolean {
    return !more || (some && (longest[i + 1]?.[j] ?? 0) >= (longest[i]?.[j + 1] ?? 0));
}

function between(a: readonly string[], b: readonly string[]): readonly string[] {
    if (a.length * b.length > most) {
        return [...a.map((line) => drawn('-', line)), ...b.map((line) => drawn('+', line))];
    }
    const longest = common(a, b);
    const out: string[] = [];
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
        const [some, more] = [i < a.length, j < b.length];
        if (some && more && a[i] === b[j]) {
            i += 1;
            j += 1;
        } else if (goes(longest, [i, some], [j, more])) {
            out.push(drawn('-', a[i] ?? ''));
            i += 1;
        } else {
            out.push(drawn('+', b[j] ?? ''));
            j += 1;
        }
    }
    return out;
}

// invariant: the change of a text is every line that goes, drawn `-`, and every line that comes, drawn `+`, in the
// order of the file; a line both texts hold is not drawn. Two texts that differ by one byte differ by one line drawn,
// a line end at the end of the file among them. A token one holds is withheld as it is drawn, and the digest of the plan
// still covers it: a line changed by its token alone is drawn gone and come.
export function changeOf(from: string, to: string): readonly string[] {
    const a = cut(from);
    const b = cut(to);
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
    const lines = between(a.slice(head, a.length - tail), b.slice(head, b.length - tail));
    return lines.length === 0 ? [] : kept(lines.join('\n')).split('\n');
}
