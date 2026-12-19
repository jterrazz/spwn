import { posix } from 'node:path';

import { clean, refused, said } from '../../program.ts';
import type { Answer, Condition } from '../../program.ts';

// value: the file the global configuration of git is, under the home of the user.

export const global = '.gitconfig';

// value: one line of a file: a section opened, with its header as written, or a key of the section above it; a
// section is known by its name in lowercase, a dot and its subsection as written.

interface Line {
    readonly header: string;
    readonly key: string;
    readonly section: string;
    readonly value: string;
}

function cut(line: string, separator: string): readonly [string, string, boolean] {
    const index = line.indexOf(separator);
    return index === -1
        ? [line, '', false]
        : [line.slice(0, index), line.slice(index + separator.length), true];
}

function sectionOf(header: string): string {
    const [section, sub, found] = cut(header, ' ');
    return found
        ? `${section.toLowerCase()}.${sub.trim().replaceAll(/^"+|"+$/gu, '')}`
        : header.toLowerCase();
}

export function at(state: Condition, file: string): string {
    return `${state.home}/${clean(file)}`;
}

function read(state: Condition, file: string): Line[] {
    const lines: Line[] = [];
    let section = '';
    for (const line of (state.files[at(state, file)] ?? '').split('\n').map((raw) => raw.trim())) {
        if (line.startsWith('[') && line.endsWith(']')) {
            const header = line.replaceAll(/^[[\]]+|[[\]]+$/gu, '');
            section = sectionOf(header);
            lines.push({ header, key: '', section, value: '' });
        } else if (line !== '') {
            const [key, value] = cut(line, '=');
            lines.push({ header: '', key: key.trim().toLowerCase(), section, value: value.trim() });
        }
    }
    return lines;
}

// invariant: git writes a section as its name in brackets and each key under it indented by a tab.

function write(state: Condition, file: string, lines: readonly Line[]): Condition {
    const next = state.clone();
    next.files[at(state, file)] = lines
        .map((l) => (l.key === '' ? `[${l.header}]\n` : `\t${l.key} = ${l.value}\n`))
        .join('');
    return next;
}

// value: a key as a line knows it, and the header git opens for it, as `includeIf.gitdir:/.path` is `path` of
// `[includeIf "gitdir:/"]`.

function split(key: string): undefined | { header: string; key: string; section: string } {
    const first = key.indexOf('.');
    const last = key.lastIndexOf('.');
    if (first < 1 || last === key.length - 1) {
        return undefined;
    }
    const header =
        first < last
            ? `${key.slice(0, first)} "${key.slice(first + 1, last)}"`
            : key.slice(0, first);
    return { header, key: key.slice(last + 1).toLowerCase(), section: sectionOf(header) };
}

export function get(state: Condition, key: string): Answer {
    const wanted = split(key);
    const found = read(state, global).findLast(
        (l) => l.section === wanted?.section && l.key === wanted.key,
    );
    return found === undefined ? refused : said({ stdout: `${found.value}\n` });
}

// invariant: the global file with every line of a key whose value is picked taken out, and the header of each section
// that loses its last key so; refused when no line is, as git 2.43 did on a bench run of 2026-11-30.

export function removed(
    state: Condition,
    key: string,
    picked: (value: string) => boolean,
): readonly [Answer, Condition] {
    const wanted = split(key);
    const gone = (l: Line): boolean =>
        wanted !== undefined &&
        l.key !== '' &&
        l.section === wanted.section &&
        l.key === wanted.key &&
        picked(l.value);
    const blocks: Line[][] = [];
    let count = 0;
    for (const l of read(state, global)) {
        if (l.key === '' || blocks.length === 0) {
            blocks.push([]);
        }
        count += gone(l) ? 1 : 0;
        blocks.at(-1)?.push(gone(l) ? { ...l, key: '\u0000' } : l);
    }
    const kept = blocks.flatMap((block) => {
        const emptied = block.some((l) => l.key === '\u0000');
        const left = block.filter((l) => l.key !== '\u0000');
        return emptied && !left.some((l) => l.key !== '') ? [] : left;
    });
    return count === 0 || wanted === undefined
        ? [refused, state]
        : [said({}), write(state, global, kept)];
}

// value: a file with a key written: in place of its last line when it replaces, else at the end of the last section
// of its name, or of a section opened at the end of the file.

export function placed(
    state: Condition,
    file: string,
    entry: { readonly key: string; readonly replaces: boolean; readonly value: string },
): readonly [Answer, Condition] {
    const wanted = split(entry.key);
    if (wanted === undefined) {
        return [refused, state];
    }
    const lines = read(state, file);
    const replaced = entry.replaces
        ? lines.findLastIndex((l) => l.section === wanted.section && l.key === wanted.key)
        : -1;
    if (replaced >= 0) {
        return [
            said({}),
            write(
                state,
                file,
                lines.map((l, index) => (index === replaced ? { ...l, value: entry.value } : l)),
            ),
        ];
    }
    const added: Line = {
        header: '',
        key: wanted.key,
        section: wanted.section,
        value: entry.value,
    };
    const last = lines.findLastIndex((l) => l.section === wanted.section);
    const opened: Line = { header: wanted.header, key: '', section: wanted.section, value: '' };
    return [
        said({}),
        write(
            state,
            file,
            last === -1 ? [...lines, opened, added] : lines.toSpliced(last + 1, 0, added),
        ),
    ];
}

// value: each key a file holds as `git config --list` says it; the `path` of each section followed is followed by the
// keys of the file it names, from the home after `~/`, else from the folder of the file that names it.

export function keys(state: Condition, file: string, follows: readonly string[] = []): string[] {
    return read(state, file)
        .filter((l) => l.key !== '')
        .flatMap((l) => {
            const listed = `${l.section}.${l.key}=${l.value}`;
            if (!follows.includes(l.section) || l.key !== 'path') {
                return [listed];
            }
            const followed = l.value.startsWith('~/')
                ? l.value.slice(2)
                : posix.join(posix.dirname(clean(file)), l.value);
            return [listed, ...keys(state, followed)];
        });
}

// value: the global file with every line of a key whose value is the pattern replaced by one: the last such line takes
// the value in its place, every earlier one leaves, with the section it was the last key of; with none, the key is added
// as `--add` adds it (git 2.43, `--fixed-value --replace-all`).

export function replacedAll(
    state: Condition,
    entry: { readonly key: string; readonly value: string; readonly pattern: string },
): readonly [Answer, Condition] {
    const wanted = split(entry.key);
    if (wanted === undefined) {
        return [refused, state];
    }
    const lines = read(state, global);
    const matches = (l: Line): boolean =>
        l.key !== '' &&
        l.section === wanted.section &&
        l.key === wanted.key &&
        l.value === entry.pattern;
    const last = lines.findLastIndex(matches);
    if (last === -1) {
        return placed(state, global, { key: entry.key, replaces: false, value: entry.value });
    }
    const blocks: Line[][] = [];
    for (const [index, l] of lines.entries()) {
        if (l.key === '' || blocks.length === 0) {
            blocks.push([]);
        }
        const kept = index === last ? { ...l, value: entry.value } : l;
        blocks.at(-1)?.push(index !== last && matches(l) ? { ...l, key: '\u0000' } : kept);
    }
    const kept = blocks.flatMap((block) => {
        const emptied = block.some((l) => l.key === '\u0000');
        const left = block.filter((l) => l.key !== '\u0000');
        return emptied && !left.some((l) => l.key !== '') ? [] : left;
    });
    return [said({}), write(state, global, kept)];
}
