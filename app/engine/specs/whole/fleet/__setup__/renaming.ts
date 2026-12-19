import {
    after,
    columnOf,
    entriesOf,
    flowScalar,
    indentOf,
    joined,
    loose,
    renamed,
    single,
    unread,
} from './yaml.ts';
import type { Entry } from './yaml.ts';

// value: the order ADR-030 gives the keys of an app; a key it does not name keeps its place after them.
const appOrder = ['bundle', 'updates', 'sudo', 'installed-if', 'install'];

// invariant: `needs` holds the one word of an administrator alone, in a flow list or as one item; anything else is
// renamed only, and said.
function sudoOf(pair: Entry, column: number): string[] {
    const under = pair.lines
        .slice(1)
        .filter((line) => !loose(line))
        .map((line) => line.trim());
    const flat = pair.value === '' ? under.join(' ') : pair.value;
    const word = 'sudo';
    if (![`[${word}]`, `['${word}']`, `- ${word}`].includes(flat)) {
        unread.push(`needs: ${pair.lines.join(' | ')}`);
        return renamed(pair, word).lines;
    }
    return [`${' '.repeat(column)}${word}: true`, ...after(pair)];
}

type Present = { readonly command?: string; readonly paths?: readonly string[] };

function presentIn(present: object): Present {
    const command =
        'command' in present && typeof present.command === 'string' ? present.command : undefined;
    const listed: unknown = 'paths' in present ? present.paths : [];
    const paths =
        Array.isArray(listed) && listed.every((one) => typeof one === 'string') ? listed : [];
    return command === undefined ? { paths } : { command, paths };
}

function presentOf(text: string): Present {
    try {
        const read: unknown = Bun.YAML.parse(text);
        const present: unknown =
            typeof read === 'object' && read !== null && 'present' in read
                ? read.present
                : undefined;
        return typeof present === 'object' && present !== null ? presentIn(present) : { paths: [] };
    } catch {
        return { paths: [] };
    }
}

// value: the way an app is seen, from `present`: its command, its one folder, or its command in its first folder, the
// one of the arm64 Macs this build pins (Homebrew's `/opt/homebrew/bin` before Intel's `/usr/local/bin`).
function seenOf(pair: Entry, column: number): string[] {
    const { command, paths: all = [] } = presentOf(
        pair.lines.map((line) => line.slice(column)).join('\n'),
    );
    const paths = command === undefined ? all : all.slice(0, 1);
    const [path] = paths;
    if (paths.length > 1 || (command === undefined && path === undefined)) {
        unread.push(`present: ${pair.lines.join(' | ')}`);
        return renamed(pair, 'installed-if').lines.map((line) => line.replace('paths:', 'path:'));
    }
    const said =
        path === undefined
            ? `command: ${flowScalar(command ?? '')}`
            : `path: ${flowScalar(command === undefined ? path : `${path}/${command}`)}`;
    return [`${' '.repeat(column)}installed-if: { ${said} }`, ...after(pair)];
}

// value: a script's own keys renamed: what it creates and its check become `installed-if`, `needs` its one word.
function scriptKeys(lines: readonly string[], column: number): string[] {
    const [before, entries] = entriesOf(lines, column);
    const pad = ' '.repeat(column);
    return joined(
        before,
        entries.map((pair) => {
            if (pair.key === 'needs') {
                return { ...pair, lines: sudoOf(pair, column) };
            }
            if (pair.key !== 'creates' && pair.key !== 'check') {
                return pair;
            }
            const value = single(pair);
            const arm = pair.key === 'creates' ? 'path' : 'script';
            return value === undefined
                ? pair
                : {
                      ...pair,
                      lines: [
                          `${pad}installed-if: { ${arm}: ${flowScalar(value)} }`,
                          ...after(pair),
                      ],
                  };
        }),
    );
}

// value: a script written as one flow map, its keys renamed in place.
function flowItem(line: string): string {
    return line
        .replaceAll(
            /\bcreates: (?<value>[^,}]+)/gu,
            (_, value: string) => `installed-if: { path: ${value.trim()} }`,
        )
        .replaceAll(
            /\bcheck: (?<value>[^,}]+)/gu,
            (_, value: string) => `installed-if: { script: ${value.trim()} }`,
        )
        .replaceAll(/\bneeds: \[(?<word>\w+)\]/gu, '$<word>: true');
}

function dashed(line: string, column: number, mark: string): string {
    return `${line.slice(0, column)}${mark}${line.slice(column + 2)}`;
}

// value: one item of a list rewritten as a mapping of its own, its dash put back on its first line; a flow item in
// place.
function item(lines: readonly string[], column: number): string[] {
    const at = lines.findIndex((line) => !loose(line));
    const first = lines[at] ?? '';
    if (first.slice(column + 2).startsWith('{')) {
        return lines.map(flowItem);
    }
    const done = scriptKeys(
        lines.map((line, index) => (index === at ? dashed(line, column, '  ') : line)),
        column + 2,
    );
    const head = done.findIndex((line) => !loose(line));
    return done.map((line, index) => (index === head ? dashed(line, column, '- ') : line));
}

function itemStarts(line: string, column: number): boolean {
    return !loose(line) && indentOf(line) === column && line.trimStart().startsWith('- ');
}

// value: each item of a list of scripts rewritten, the lines before its first item kept.
function items(lines: readonly string[]): string[] {
    const column = columnOf(lines) ?? 0;
    const groups: string[][] = [[]];
    for (const line of lines) {
        if (itemStarts(line, column)) {
            groups.push([]);
        }
        groups.at(-1)?.push(line);
    }
    const [before = [], ...listed] = groups;
    return [...before, ...listed.flatMap((one) => item(one, column))];
}

function below(pair: Entry, change: (lines: string[], column: number) => string[]): Entry {
    const [head = '', ...rest] = pair.lines;
    const column = columnOf(rest);
    if (column !== undefined) {
        return { ...pair, lines: [head, ...change(rest, column)] };
    }
    if (/[{[]/u.test(pair.value) && /\b(?:script|user|present|needs|creates|check):/u.test(head)) {
        unread.push(`flow: ${head}`);
        return { ...pair, lines: [flowItem(head)] };
    }
    return pair;
}

function scriptsOf(rest: string[], column: number): string[] {
    return rest
        .find((line) => !loose(line))
        ?.trimStart()
        .startsWith('- ') === true
        ? items(rest)
        : scriptKeys(rest, column);
}

// value: the managers an app names, under `install` now: each script's keys renamed, Homebrew's package said so.
function installKeys(lines: readonly string[], column: number): string[] {
    const [before, entries] = entriesOf(lines, column);
    return joined(
        before,
        entries.map((pair) => {
            if (pair.key === 'script') {
                return below(pair, scriptsOf);
            }
            if (pair.key !== 'pkg') {
                return pair;
            }
            return below(pair, (rest, inner) => {
                const [first, pkg] = entriesOf(rest, inner);
                return joined(
                    first,
                    pkg.map((one) => (one.key === 'user' ? renamed(one, 'homebrew') : one)),
                );
            });
        }),
    );
}

function rank(key: string): number {
    const at = appOrder.indexOf(key);
    return at === -1 ? appOrder.length : at;
}

function appKey(pair: Entry, column: number): Entry {
    switch (pair.key) {
        case 'from': {
            return below(renamed(pair, 'install'), installKeys);
        }
        case 'present': {
            return { ...pair, key: 'installed-if', lines: seenOf(pair, column) };
        }
        case 'needs': {
            return { ...pair, key: 'sudo', lines: sudoOf(pair, column) };
        }
        default: {
            return pair;
        }
    }
}

function appKeys(lines: readonly string[], column: number): string[] {
    const [before, entries] = entriesOf(lines, column);
    return joined(
        before,
        entries
            .map((pair) => appKey(pair, column))
            .toSorted((one, other) => rank(one.key) - rank(other.key)),
    );
}

const policyKeys = new Set(['prefer', 'deny']);

// value: `prefer` and `deny` of a Machinefile under one `managers`, where the first of them stood.
function managed(entries: readonly Entry[], column: number): Entry[] {
    const first = entries.findIndex((one) => policyKeys.has(one.key));
    if (first === -1) {
        return [...entries];
    }
    const managers: Entry = {
        key: 'managers',
        lines: [
            `${' '.repeat(column)}managers:`,
            ...entries
                .filter((one) => policyKeys.has(one.key))
                .flatMap((one) => one.lines.map((line) => (line === '' ? line : `    ${line}`))),
        ],
        value: '',
    };
    return entries.flatMap((one, at) =>
        at === first ? [managers] : policyKeys.has(one.key) ? [] : [one],
    );
}

function entriesOrNone(lines: readonly string[], column: number): [string[], Entry[]] | undefined {
    try {
        return entriesOf(lines, column);
    } catch {
        return undefined;
    }
}

// invariant: a document is rewritten by its top-level keys alone: an `app` by ADR-030's words, `prefer` and `deny`
// under `managers`; a document that holds neither comes back as it was, and one it cannot read whole is said.
export function rewritten(text: string): string {
    const lines = text.split('\n');
    const column = columnOf(lines) ?? 0;
    const read = entriesOrNone(lines, column);
    if (read === undefined || !read[1].some((one) => ['app', 'prefer', 'deny'].includes(one.key))) {
        return text;
    }
    const [before, entries] = read;
    try {
        const done = managed(entries, column).map((pair) =>
            pair.key === 'app' ? below(pair, appKeys) : pair,
        );
        return joined(before, done).join('\n');
    } catch (error) {
        const said = error instanceof Error ? error.message : String(error);
        unread.push(`${said} | in: ${lines.slice(0, 3).join(' | ')}`);
        return text;
    }
}
