import { posix } from 'node:path';

import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Answer, Condition, Respond } from '../../program.ts';
import { at, get, global, keys, placed, removed, replacedAll } from './file.ts';

function listed(state: Condition, said1: readonly string[]): readonly [Answer, Condition] {
    return [
        at(state, global) in state.files
            ? said({ stdout: said1.map((key) => `${key}\n`).join('') })
            : refused,
        state,
    ];
}

// value: the section whose path git follows wherever it runs, and the one it follows in every repository and outside
// none, as git 2.43 did on a bench run of 2026-11-30.

const include = 'include';
const everywhere = 'includeif.gitdir:/';

// invariant: a key with no dot names no section: git refuses to set it with exit 2 and writes nothing (git 2.43).

const set: Respond = (state, words) => {
    const key = words.key ?? '';
    if (!key.includes('.')) {
        return [
            said({ exit: 2, stderr: `error: key does not contain a section: ${key}\n` }),
            state,
        ];
    }
    return placed(state, global, { key, replaces: true, value: words.value ?? '' });
};

// invariant: git writes a file through a lock beside it, so a file whose folder is not there is refused with exit 255
// naming the path as given, and nothing is written (git 2.43).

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
    return placed(state, path, { key: words.key ?? '', replaces: true, value: words.value ?? '' });
};

// value: the words every run of the engine's git leads with: no hook runs, and no transport but https and ssh.

const guarded =
    '-c core.hooksPath=/dev/null -c protocol.allow=never -c protocol.https.allow=always -c protocol.ssh.allow=always';

function refusedTransport(address: string): string | undefined {
    if (address.startsWith('ext::')) {
        return 'ext';
    }
    return address.startsWith('file://') ? 'file' : undefined;
}

function fatal(line: string): Answer {
    return said({ exit: 128, stderr: `fatal: ${line}\n` });
}

// invariant: a clone into a folder that holds anything is refused before its address is read, then a transport not
// allowed, and nothing is written (git 2.43).

const clone: Respond = (state, words) => {
    const into = words.into ?? '';
    if (Object.keys(state.files).some((file) => file.startsWith(`${at(state, into)}/`))) {
        return [
            fatal(`destination path '${into}' already exists and is not an empty directory.`),
            state,
        ];
    }
    const transport = refusedTransport(words.address ?? '');
    return [
        transport === undefined ? refused : fatal(`transport '${transport}' not allowed`),
        state,
    ];
};

// invariant: a fetch runs in its copy by `-C`, refused when that folder is not there, refused when it holds no
// repository, then refused on a transport not allowed; over `file://` git first writes an empty `FETCH_HEAD` (2.43).

const fetch: Respond = (state, words) => {
    const given = words.copy ?? '';
    const copy = at(state, given);
    if (!state.holds(copy)) {
        return [fatal(`cannot change to '${given}': No such file or directory`), state];
    }
    const transport = refusedTransport(words.address ?? '');
    if (!state.holds(`${copy}/.git`) || transport === undefined) {
        return [refused, state];
    }
    if (transport !== 'file') {
        return [fatal(`transport '${transport}' not allowed`), state];
    }
    const next = state.clone();
    next.files[`${copy}/.git/FETCH_HEAD`] = '';
    return [fatal("transport 'file' not allowed"), next];
};

const initialised: Respond = (state, words) => {
    const folder = at(state, words.folder ?? '');
    if (state.exists(folder)) {
        return [refused, state];
    }
    const next = state.clone();
    next.files[`${folder}/.git/HEAD`] = 'ref: refs/heads/master\n';
    return [said({}), next];
};

export const program = defineModel({
    scenarios: [
        {
            respond: clone,
            shape: `${guarded} clone --quiet --no-checkout --no-tags -- <address> <into>`,
        },
        {
            respond: fetch,
            shape: `${guarded} -C <copy> fetch --quiet --no-tags -- <address> HEAD`,
        },
        { respond: initialised, shape: 'init --quiet <folder>' },
        {
            respond: (state, words) => [get(state, words.key ?? ''), state],
            shape: 'config --global --get <key>',
        },
        {
            respond: (state) => listed(state, keys(state, global)),
            shape: 'config --global --list',
        },
        {
            respond: (state) => listed(state, keys(state, global, [include])),
            shape: 'config --global --includes --list',
        },
        {
            respond: (state, words) => removed(state, words.key ?? '', () => true),
            shape: 'config --global --unset-all <key>',
        },
        {
            respond: (state, words) =>
                removed(state, words.key ?? '', (value) => value === words.value),
            shape: 'config --global --fixed-value --unset-all <key> <value>',
        },
        {
            respond: (state, words) =>
                placed(state, global, {
                    key: words.key ?? '',
                    replaces: false,
                    value: words.value ?? '',
                }),
            shape: 'config --global --add <key> <value>',
        },
        {
            respond: (state, words) =>
                replacedAll(state, {
                    key: words.key ?? '',
                    pattern: words.pattern ?? '',
                    value: words.value ?? '',
                }),
            shape: 'config --global --fixed-value --replace-all <key> <value> <pattern>',
        },
        { respond: set, shape: 'config --global <key> <value>' },
        { respond: setIn, shape: 'config --file <path> <key> <value>' },
    ],
    description:
        "`git config` of the global file and of a file of its own, as far as a case has said, and the copies of a shared source as the engine's git runs them; it reads the keys of the global file and of each file it includes.",
    observe: (state) => keys(state, global, [include, everywhere]),
    program: 'git',
});
