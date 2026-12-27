// value: the characters Go's `unicode.IsSpace` takes for space, which its `strings.Fields` splits on and its
// `strings.TrimSpace` takes away: JavaScript's own `\s` differs, holding U+FEFF and not U+0085.
const space = String.raw`\t\n\v\f\r \u0085   -     　`;

const runs = new RegExp(`[${space}]+`, 'u');
const ends = new RegExp(`^[${space}]+|[${space}]+$`, 'gu');

// value: the words of a text between its runs of space, as Go's `strings.Fields` says them.
export function fields(text: string): readonly string[] {
    return text.split(runs).filter((one) => one !== '');
}

// value: a text with its space taken away at both ends, as Go's `strings.TrimSpace` says it.
export function trimmed(text: string): string {
    return text.replaceAll(ends, '');
}
