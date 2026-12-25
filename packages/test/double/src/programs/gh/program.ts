import { defineModel } from '../../define.ts';
import { said } from '../../program.ts';
import type { Respond } from '../../program.ts';

// value: where GitHub's own program keeps its sign-in, under the home: the host, the account and the token, in the
// file it writes when its keyring is not used.

const hosts = '.config/gh/hosts.yml';

// value: what GitHub answers a token it does not take, as `gh` hands it over: laid out by `gh`, its lines closed by a
// carriage return and a line feed and its last by neither, and never read by `--jq`.

const unread =
    '{\r\n  "message": "Bad credentials",\r\n  "documentation_url": "https://docs.github.com/rest",\r\n  "status": "401"\r\n}';

function token(file: string): string {
    for (const line of file.split('\n')) {
        const trimmed = line.trim();
        if (trimmed.startsWith('oauth_token: ')) {
            return trimmed.slice('oauth_token: '.length);
        }
    }
    return '';
}

const login: Respond = (state) => {
    const kept = state.files[`${state.home}/${hosts}`];
    if (kept === undefined) {
        return [
            said({
                exit: 4,
                stderr: 'To get started with GitHub CLI, please run:  gh auth login\nAlternatively, populate the GH_TOKEN environment variable with a GitHub API authentication token.\n',
            }),
            state,
        ];
    }
    const taken = state.signed[token(kept)];
    if (taken !== undefined) {
        return [said({ stdout: `${taken}\n` }), state];
    }
    return [said({ exit: 1, stderr: 'gh: Bad credentials (HTTP 401)\n', stdout: unread }), state];
};

export const program = defineModel({
    scenarios: [{ respond: login, shape: 'api user --jq .login' }],
    description:
        "GitHub's own program, `gh`, as far as a case has said what it answers: `api user --jq .login`, the account the token of its file is taken as. With no file it asks to be signed in and exits 4; a token GitHub refuses is a 401, GitHub's own answer on stdout, and exits 1; a token the state says GitHub takes prints its account. It reads nothing of a machine it writes.",
    program: 'gh',
});
