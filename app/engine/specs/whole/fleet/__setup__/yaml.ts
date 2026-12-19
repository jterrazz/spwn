const keyed = /^(?<lead> *)(?<dash>- )?(?<key>[A-Za-z0-9_-]+):(?<rest>(?: .*)?)$/u;

// value: what the rewrite could not read whole, said so a person finishes it: a case of the ledger written wrong on
// purpose among them.
export const unread: string[] = [];

export function indentOf(line: string): number {
    return line.length - line.trimStart().length;
}

export function loose(line: string): boolean {
    const trimmed = line.trim();
    return trimmed === '' || trimmed.startsWith('#');
}

// value: one key of a mapping as its lines are written: the key, its value on its own line, and the lines below it.
export type Entry = { readonly key: string; readonly value: string; readonly lines: string[] };

function keyAt(line: string, column: number): Entry | undefined {
    const found = keyed.exec(line)?.groups;
    return loose(line) ||
        indentOf(line) !== column ||
        found?.dash !== undefined ||
        found?.key === undefined
        ? undefined
        : { key: found.key, lines: [line], value: (found.rest ?? '').trim() };
}

// value: the entries of a mapping whose keys stand at the column given, the lines before its first key kept apart.
export function entriesOf(lines: readonly string[], column: number): [string[], Entry[]] {
    const before: string[] = [];
    const entries: Entry[] = [];
    for (const line of lines) {
        const pair = keyAt(line, column);
        if (pair !== undefined) {
            entries.push(pair);
            continue;
        }
        if (!loose(line) && indentOf(line) <= column) {
            throw new Error(`keys: a line out of its mapping at column ${String(column)}: ${line}`);
        }
        (entries.at(-1)?.lines ?? before).push(line);
    }
    return [before, entries];
}

export function joined(before: readonly string[], entries: readonly Entry[]): string[] {
    return [...before, ...entries.flatMap((one) => one.lines)];
}

// value: the column of the first line of a block that holds a key or an item, none for a block of loose lines alone.
export function columnOf(lines: readonly string[]): number | undefined {
    const first = lines.find((line) => !loose(line));
    return first === undefined ? undefined : indentOf(first);
}

// value: a scalar as a flow map holds it: written as it was when quoted, or when plain and safe inside braces.
export function flowScalar(raw: string): string {
    if (raw.startsWith("'") || raw.startsWith('"')) {
        return raw;
    }
    return /[,[\]{}]|: | #/u.test(raw) || raw.startsWith('-')
        ? `'${raw.replaceAll("'", "''")}'`
        : raw;
}

export function single(pair: Entry): string | undefined {
    if (pair.value === '' || pair.lines.slice(1).some((line) => !loose(line))) {
        unread.push(`${pair.key}: ${pair.lines.join(' | ')}`);
        return undefined;
    }
    return pair.value;
}

export function renamed(pair: Entry, to: string): Entry {
    const [head = '', ...rest] = pair.lines;
    return { ...pair, key: to, lines: [head.replace(`${pair.key}:`, `${to}:`), ...rest] };
}

// value: the blank lines and comments an pair ends with, kept when its own lines are written anew.
export function after(pair: Entry): string[] {
    const last = pair.lines.findLastIndex((line) => !loose(line));
    return pair.lines.slice(last + 1);
}
