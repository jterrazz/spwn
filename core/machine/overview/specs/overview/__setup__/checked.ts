import { document } from '../../../../../plugin/manifest.ts';
import { askedOf } from '../../../internal/application/check.ts';

// value: what the tools of a machine print, by the words they are run with, one print per state the tool can be in:
// the fake machines a check that names its read is run on. A Mac's as macOS 26 prints them, gh's as gh 2 does, and
// Linux's as Ubuntu 24.04 does, `ffmpeg -version` and `fc-list --format=present` read there (2026-12-15).
type Print = string | { output: string; errors: string; exit: number };
const prints = new Map<string, readonly Print[]>([
    ['job-check browser-ready', ['browser-ready: works\n', 'browser-ready: broken\n']],
    [
        'job-check claude-auth',
        ['claude-auth: signed in\n', 'claude-auth: signed out\n', 'claude-auth: broken\n'],
    ],
    ['job-check compiler-ready', ['compiler-ready: works\n', 'compiler-ready: broken\n']],
    ['job-check docker-daemon', ['docker-daemon: works\n', 'docker-daemon: broken\n']],
    ['job-check duckdb-answers', ['duckdb-answers: works\n', 'duckdb-answers: broken\n']],
    ['job-check encoder-ready', ['encoder-ready: works\n', 'encoder-ready: broken\n']],
    ['job-check fonts-ready', ['fonts-ready: works\n', 'fonts-ready: broken\n']],
    [
        'job-check hyperframes-doctor',
        ['hyperframes-doctor: works\n', 'hyperframes-doctor: broken\n'],
    ],
    [
        'job-check hyperframes-telemetry',
        ['hyperframes-telemetry: works\n', 'hyperframes-telemetry: broken\n'],
    ],
    ['job-check jupyter-kernel', ['jupyter-kernel: works\n', 'jupyter-kernel: broken\n']],
    ['job-check ocr-ready', ['ocr-ready: works\n', 'ocr-ready: broken\n']],
    ['job-check spreadsheet-ready', ['spreadsheet-ready: works\n', 'spreadsheet-ready: broken\n']],
    [
        'csrutil status',
        [
            'System Integrity Protection status: enabled.',
            'System Integrity Protection status: disabled.',
        ],
    ],
    ['fc-list --format=present', ['presentpresentpresent']],
    ['fdesetup status', ['FileVault is On.', 'FileVault is Off.']],
    [
        'ffmpeg -version',
        ['ffmpeg version 6.1.1-3ubuntu5 Copyright (c) 2000-2023 the FFmpeg developers'],
    ],
    [
        'gh auth status',
        [
            'github.com\n  ✓ Logged in to github.com account octocat (keyring)',
            {
                exit: 1,
                output: '',
                errors: 'You are not logged into any GitHub hosts. To log in, run: gh auth login\n',
            },
        ],
    ],
    ['spctl --status', ['assessments enabled', 'assessments disabled']],
    ['timedatectl show --property=NTPSynchronized --value', ['yes\n', 'no\n']],
]);

// value: why one check is not read on the fake machines, empty when it is: its read is a tool a fake machine holds,
// and each state of that tool is read as one of its values, each state another.
export function unread(given: NonNullable<ReturnType<typeof askedOf>>, name: string): string {
    const [words = []] = given.asks;
    const states = prints.get(words.join(' '));
    if (states === undefined) {
        return `${name}: no fake machine holds \`${words.join(' ')}\``;
    }
    const read = states.map((output) =>
        given.value([typeof output === 'string' ? { exit: 0, output } : output], new Date(0)),
    );
    if (read.includes(undefined)) {
        return `${name}: a state of \`${words.join(' ')}\` is read as none of its values`;
    }
    return new Set(read).size === states.length
        ? ''
        : `${name}: two states of \`${words.join(' ')}\` are read as one value`;
}

// invariant: a plugin's checks, run once on the fake machines: a document that gives checks is green only when each
// names a read, a tool a fake machine holds, and every state of that tool is read as a value of its own by the text the check
// names for it; so a read whose words change, a value whose text changes, and a check with no read are each red. A
// document with no check is run by the run it is handed.
export function checkedRun(next: (text: string) => string): (text: string) => string {
    return (text) => {
        const [read, , refused] = document.parse('manifest', text);
        if (read === undefined || refused.length > 0) {
            return refused.error();
        }
        const checks = read.checks ?? [];
        if (checks.length === 0) {
            return next(text);
        }
        for (const check of checks) {
            const asked = check.read === undefined ? undefined : askedOf(check);
            const said =
                asked === undefined ? `${check.name}: it names no read` : unread(asked, check.name);
            if (said !== '') {
                return said;
            }
        }
        return '';
    };
}
