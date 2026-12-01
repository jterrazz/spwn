import { posix } from 'node:path';

import { clean, said, unproven } from '../../program.ts';
import type { Answer, Model, Respond, State } from '../../program.ts';

// value: the file the global configuration of git is, under the home of the user.
const global = '.gitconfig';

// value: one line of a file: a section opened, with its header as it is written, or a key of the section above it. A
// section is known by its name in lowercase, then a dot and its subsection as written, as `includeif.gitdir:/`.
interface Line {
    readonly header: string;
    readonly key: string;
    readonly section: string;
    readonly value: string;
}

function cut(text: string, separator: string): readonly [string, string, boolean] {
    const at = text.indexOf(separator);
    return at === -1
        ? [text, '', false]
        : [text.slice(0, at), text.slice(at + separator.length), true];
}

// value: the section a header names, as `includeIf "gitdir:/"` names `includeif.gitdir:/`.
function named(header: string): string {
    const [section, sub, found] = cut(header, ' ');
    return found
        ? `${section.toLowerCase()}.${sub.trim().replaceAll(/^"+|"+$/gu, '')}`
        : header.toLowerCase();
}

// value: where a file is in the state: a path from the home, the one working directory a case and a step run in.
function at(state: State, file: string): string {
    return `${state.home}/${clean(file)}`;
}

// value: a file, line by line; a file that is not there holds no line.
function read(state: State, file: string): Line[] {
    const lines: Line[] = [];
    let section = '';
    for (const raw of (state.files[at(state, file)] ?? '').split('\n')) {
        const text = raw.trim();
        if (text === '') {
            continue;
        }
        if (text.startsWith('[') && text.endsWith(']')) {
            const header = text.replaceAll(/^[[\]]+|[[\]]+$/gu, '');
            section = named(header);
            lines.push({ header, key: '', section, value: '' });
            continue;
        }
        const [key, value] = cut(text, '=');
        lines.push({ header: '', key: key.trim().toLowerCase(), section, value: value.trim() });
    }
    return lines;
}

// invariant: git writes a section as its name in brackets and each key under it indented by a tab.
function write(state: State, file: string, lines: readonly Line[]): State {
    const next = state.clone();
    next.files[at(state, file)] = lines
        .map((l) => (l.key === '' ? `[${l.header}]\n` : `\t${l.key} = ${l.value}\n`))
        .join('');
    return next;
}

// value: a key is a section, a dot and a name, or a section, a dot, a subsection, a dot and a name: the section is said
// as a line knows it, and its header as git writes it when it opens one, as `includeIf.gitdir:/.path` is the key
// `path` of `[includeIf "gitdir:/"]`.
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
    return { header, key: key.slice(last + 1).toLowerCase(), section: named(header) };
}

const get: Respond = (state, words) => {
    const wanted = split(words.key ?? '');
    if (wanted === undefined) {
        return [unproven, state];
    }
    const found = read(state, global).findLast(
        (l) => l.section === wanted.section && l.key === wanted.key,
    );
    return [found === undefined ? unproven : said({ stdout: `${found.value}\n` }), state];
};

function listed(state: State, keys: readonly string[]): readonly [Answer, State] {
    if (!(at(state, global) in state.files)) {
        return [unproven, state];
    }
    return [said({ stdout: keys.map((key) => `${key}\n`).join('') }), state];
}

// invariant: the global file with every line of a key whose value is picked taken out, and the header of each section
// that loses its last key so; unproven when no line is. Git 2.43 does so, on a bench run of 2026-11-30.
function removed(
    state: State,
    key: string,
    picked: (value: string) => boolean,
): readonly [Answer, State] {
    const wanted = split(key);
    if (wanted === undefined) {
        return [unproven, state];
    }
    const kept: Line[] = [];
    let block: Line[] = [];
    let count = 0;
    let emptied = false;
    const flush = (): void => {
        if (!emptied || block.some((l) => l.key !== '')) {
            kept.push(...block);
        }
        block = [];
        emptied = false;
    };
    for (const l of read(state, global)) {
        if (l.key === '') {
            flush();
        }
        if (
            l.key !== '' &&
            l.section === wanted.section &&
            l.key === wanted.key &&
            picked(l.value)
        ) {
            count += 1;
            emptied = true;
            continue;
        }
        block.push(l);
    }
    flush();
    return count === 0 ? [unproven, state] : [said({}), write(state, global, kept)];
}

// value: a file with a key written: in place of its last line when it replaces, else as a new line at the end of the
// last section of its name, or of a section opened at the end of the file.
function placed(
    state: State,
    file: string,
    key: string,
    value: string,
    replaces: boolean,
): readonly [Answer, State] {
    const wanted = split(key);
    if (wanted === undefined) {
        return [unproven, state];
    }
    const lines = read(state, file);
    if (replaces) {
        const last = lines.findLastIndex(
            (l) => l.section === wanted.section && l.key === wanted.key,
        );
        if (last !== -1) {
            lines[last] = { ...(lines[last] as Line), value };
            return [said({}), write(state, file, lines)];
        }
    }
    const added: Line = { header: '', key: wanted.key, section: wanted.section, value };
    const last = lines.findLastIndex((l) => l.section === wanted.section);
    if (last === -1) {
        return [
            said({}),
            write(state, file, [
                ...lines,
                { header: wanted.header, key: '', section: wanted.section, value: '' },
                added,
            ]),
        ];
    }
    return [said({}), write(state, file, lines.toSpliced(last + 1, 0, added))];
}

// value: each key a file holds, as `git config --list` says one: its section, a dot, its name, `=`, its value; the
// `path` of each section followed is followed by the keys of the file it names, a path from the home when it opens
// with `~/`, and otherwise from the directory of the file that names it.
function keys(state: State, file: string, follows: readonly string[] = []): string[] {
    const said: string[] = [];
    for (const l of read(state, file)) {
        if (l.key === '') {
            continue;
        }
        said.push(`${l.section}.${l.key}=${l.value}`);
        if (follows.includes(l.section) && l.key === 'path') {
            const followed = l.value.startsWith('~/')
                ? l.value.slice(2)
                : posix.join(posix.dirname(clean(file)), l.value);
            said.push(...keys(state, followed));
        }
    }
    return said;
}

// value: the section whose path git follows wherever it runs, and the one it follows in every repository and outside
// none, as git 2.43 did on a bench run of 2026-11-30.
const include = 'include';
const everywhere = 'includeif.gitdir:/';

// invariant: a key with no dot names no section: git refuses to set it with exit 2 and a line on stderr, and writes
// nothing, as git 2.43 did on a bench run of 2026-11-30.
const set: Respond = (state, words) => {
    const key = words.key ?? '';
    if (!key.includes('.')) {
        return [
            said({ exit: 2, stderr: `error: key does not contain a section: ${key}\n` }),
            state,
        ];
    }
    return placed(state, global, key, words.value ?? '', true);
};

// invariant: git writes a file of its own through a lock beside it, so a file whose folder is not there is refused
// with exit 255 and a line on stderr naming the path as it was given, and nothing is written, as git 2.43 did on a
// bench run of 2026-11-30.
const setIn: Respond = (state, words) => {
    const path = words.path ?? '';
    if (!state.holds(posix.dirname(at(state, path)))) {
        return [
            said({
                exit: 255,
                stderr: `error: could not lock config file ${path}: No such file or directory\n`,
            }),
            state,
        ];
    }
    return placed(state, path, words.key ?? '', words.value ?? '', true);
};

// value: the words every run of the engine's git leads with: no hook runs, and no transport but https and ssh.
const guarded =
    '-c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always';

// value: the transport git refuses an address over when only https and ssh are allowed, none for one it would reach.
function refused(address: string): string | undefined {
    if (address.startsWith('ext::')) {
        return 'ext';
    }
    return address.startsWith('file://') ? 'file' : undefined;
}

function fatal(text: string): Answer {
    return said({ exit: 128, stderr: `fatal: ${text}\n` });
}

// invariant: a clone into a folder that holds anything is refused before its address is read, then a transport that
// is not allowed, and nothing is written, as git 2.43 did on a bench run of 2026-11-30.
const clone: Respond = (state, words) => {
    const into = words.into ?? '';
    if (Object.keys(state.files).some((file) => file.startsWith(`${at(state, into)}/`))) {
        return [
            fatal(`destination path '${into}' already exists and is not an empty directory.`),
            state,
        ];
    }
    const transport = refused(words.address ?? '');
    return [
        transport === undefined ? unproven : fatal(`transport '${transport}' not allowed`),
        state,
    ];
};

// invariant: a fetch runs in its copy by `-C`, refused when that folder is not there, then when it holds no
// repository, which no case says yet, then on a transport that is not allowed; refused over `file://`, git has written
// an empty `FETCH_HEAD` first, as git 2.43 did on a bench run of 2026-11-30.
const fetch: Respond = (state, words) => {
    const named = words.copy ?? '';
    const copy = at(state, named);
    if (!state.holds(copy)) {
        return [fatal(`cannot change to '${named}': No such file or directory`), state];
    }
    const transport = refused(words.address ?? '');
    if (!state.holds(`${copy}/.git`) || transport === undefined) {
        return [unproven, state];
    }
    if (transport !== 'file') {
        return [fatal(`transport '${transport}' not allowed`), state];
    }
    const next = state.clone();
    next.files[`${copy}/.git/FETCH_HEAD`] = '';
    return [fatal("transport 'file' not allowed"), next];
};

// value: `git init --quiet` of a folder that is not there makes it, a repository in it, and prints nothing; a folder
// that is there is unproven.
const initialised: Respond = (state, words) => {
    const folder = at(state, words.folder ?? '');
    if (state.exists(folder)) {
        return [unproven, state];
    }
    const next = state.clone();
    next.files[`${folder}/.git/HEAD`] = 'ref: refs/heads/master\n';
    return [said({}), next];
};

// value: `git config`, as far as a case has said what it answers: a key of the global file, of a section or of a
// subsection, is set, added, read back, listed with or without the files it includes outside a repository, and unset,
// by its name or by its name and value; a key is set in a file named by its path from the working directory, which is
// the home, and refused when the folder of that file is not there. A key set with no section is refused as git refuses
// it. Any other key git refuses, a key read or unset that the file does not hold and a list with no file are answered
// by a silent or a fatal exit no case has said yet, so each is unproven. It answers too the copies of a shared source,
// as the engine's git runs them, its hooks off and https and ssh the only transports allowed: a clone or a fetch over a
// transport run as a program (`ext::`) or of a local file (`file://`) is refused with exit 128 before anything is
// reached, a clone into a folder that holds a file and a fetch into a copy that is not there too, and `init --quiet`
// makes the repository a fetch runs in. A clone or a fetch that reaches an address is unproven. What it reads of a
// machine, where a commit is signed, is the keys of the global file and of each file it includes there.
export function model(): Model {
    return {
        claims: [
            {
                answer: clone,
                shape: `${guarded} clone --quiet --no-checkout --no-tags -- <address> <into>`,
            },
            {
                answer: fetch,
                shape: `${guarded} -C <copy> fetch --quiet --no-tags -- <address> HEAD`,
            },
            { answer: initialised, shape: 'init --quiet <folder>' },
            { answer: get, shape: 'config --global --get <key>' },
            {
                answer: (state) => listed(state, keys(state, global)),
                shape: 'config --global --list',
            },
            {
                answer: (state) => listed(state, keys(state, global, [include])),
                shape: 'config --global --includes --list',
            },
            {
                answer: (state, words) => removed(state, words.key ?? '', () => true),
                shape: 'config --global --unset-all <key>',
            },
            {
                answer: (state, words) =>
                    removed(state, words.key ?? '', (value) => value === words.value),
                shape: 'config --global --fixed-value --unset-all <key> <value>',
            },
            {
                answer: (state, words) =>
                    placed(state, global, words.key ?? '', words.value ?? '', false),
                shape: 'config --global --add <key> <value>',
            },
            { answer: set, shape: 'config --global <key> <value>' },
            { answer: setIn, shape: 'config --file <path> <key> <value>' },
        ],
        observe: (state) => keys(state, global, [include, everywhere]),
        program: 'git',
    };
}
