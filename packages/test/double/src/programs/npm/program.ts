import { posix } from 'node:path';

import { defineModel } from '../../define.ts';
import { clean, refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

// value: where npm keeps the token of its registry, under the home, and the key it writes it under; the key its cache
// is set by, and the folder of the home it keeps its cache in when nothing sets it.

const npmrc = '.npmrc';
const key = '//registry.npmjs.org/:_authToken=';
const cacheKey = 'cache';
const cache = '.npm';

// value: the value of a key of an `.npmrc`, the last line that sets it, spaces around the `=` and the value dropped.

function setting(file: string, name: string): string | undefined {
    let value: string | undefined;
    for (const line of file.split('\n')) {
        const at = line.indexOf('=');
        if (at !== -1 && line.slice(0, at).trim() === name) {
            value = line.slice(at + 1).trim();
        }
    }
    return value;
}

// invariant: the cache is the `cache=` of the home's `.npmrc`, a path that opens with `~/` read below the home and a
// whole path as it is, each made clean; with no such line it is `.npm` under the home. Any other value, relative or
// naming a variable, is refused. Every run of npm makes the folder of its cache and the `_logs` folder in it, where it
// writes a log of the run, named by its moment; no case reads that log, so the state holds the folders alone.

const cached: Respond = (state) => {
    const said1 = setting(state.files[`${state.home}/${npmrc}`] ?? '', cacheKey);
    let at: string;
    if (said1 === undefined) {
        at = posix.join(state.home, cache);
    } else if (said1.startsWith('~/')) {
        at = clean(posix.join(state.home, said1.slice(2)));
    } else if (posix.isAbsolute(said1) && !said1.includes('$')) {
        at = clean(said1);
    } else {
        return [refused, state];
    }
    const next = state.clone();
    next.folders[at] = true;
    next.folders[`${at}/_logs`] = true;
    return [said({ stdout: `${at}\n` }), next];
};

function kept(file: string): string {
    for (const line of file.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith(key)) {
            return trimmed.slice(key.length);
        }
    }
    return '';
}

// value: what npm closes each failure with when it is told to keep no log of its runs.
const unlogged = 'npm error Log files were not written due to the config logs-max=0\n';

const whoami: Respond = (state) => {
    const token = kept(state.files[`${state.home}/${npmrc}`] ?? '');
    if (token === '') {
        return [
            said({
                exit: 1,
                stderr: `npm error code ENEEDAUTH\nnpm error need auth This command requires you to be logged in.\nnpm error need auth You need to authorize this machine using \`npm adduser\`\n${unlogged}`,
            }),
            state,
        ];
    }
    const account = state.signed[token];
    if (account !== undefined) {
        return [said({ stdout: `${account}\n` }), state];
    }
    return [
        said({
            exit: 1,
            stderr: `npm error code E401\nnpm error 401 Unauthorized - GET https://registry.npmjs.org/-/whoami\n${unlogged}`,
        }),
        state,
    ];
};

export const program = defineModel({
    scenarios: [
        { respond: whoami, shape: 'whoami --logs-max=0' },
        { respond: cached, shape: 'config get cache' },
    ],
    description:
        "Npm, as far as a case has said what it answers: `whoami --logs-max=0`, the account the registry takes the token of the home's `.npmrc` as, with no file of logs written, so nothing it prints names a moment, and with no notice of a newer npm, which a real one adds the days it finds one. With no token it needs a sign-in, a token the registry refuses is a 401, each exiting 1; a token the state says the registry takes prints its account. And `config get cache`, the whole path of the folder it keeps its cache in.",
    program: 'npm',
});
