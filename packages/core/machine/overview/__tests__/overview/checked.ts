import { newMachine } from '../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { compose, judging } from '../../composition.ts';
import type { Checked } from '../../composition.ts';
import type { askedOf } from '../../internal/application/check.ts';
import { expecting } from './library.ts';

// value: what the tools of a machine print, by the words they are run with, one print per state the tool can be in:
// the fake machines a check that names its read is run on. A Mac's as macOS 26 prints them, gh's as gh 2 does, and
// Linux's as Ubuntu 24.04 does, `ffmpeg -version` and `fc-list --format=present` read there (2026-12-15).
type Print = string | { output: string; errors: string; exit: number };

// value: what a run that printed it answers: a text alone is the output of a run that ended well.
function ranOf(print: Print): Exclude<Print, string> {
    return typeof print === 'string' ? { errors: '', exit: 0, output: print } : print;
}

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
    ['rea-check analysis-ready', ['analysis-ready: ok\n', 'analysis-ready: broken\n']],
    ['rea-check formats-ready', ['formats-ready: ok\n', 'formats-ready: broken\n']],
    ['rea-check providers-ready', ['providers-ready: ok\n', 'providers-ready: broken\n']],
    ['rea-check rea-ready', ['rea-ready: ok\n', 'rea-ready: broken\n']],
    ['rea-check rea-skill-ready', ['rea-skill-ready: ok\n', 'rea-skill-ready: broken\n']],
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
    const read = states.map((state) => given.value([ranOf(state)], new Date(0)));
    if (read.includes(undefined)) {
        return `${name}: a state of \`${words.join(' ')}\` is read as none of its values`;
    }
    return new Set(read).size === states.length
        ? ''
        : `${name}: two states of \`${words.join(' ')}\` are read as one value`;
}

// value: a Library that holds one plugin alone, as the engine hands it to a brick.
export function onlyOf(
    plugin: string,
    text: string,
): Required<Pick<Checked, 'plugin' | 'plugins'>> {
    return {
        plugin: async (_context, name) =>
            await Promise.resolve([new TextEncoder().encode(text), name === plugin] as const),
        plugins: async () => await Promise.resolve([plugin]),
    };
}

// invariant: a check is read by the brick itself: the Library finds it in the plugin's file, the machine runs the
// words the file names, and the row says the value whose text was printed. One answer for each state of the tool.
export async function judgedBy(
    text: string,
    [name, words]: readonly [string, readonly string[]],
    want: string,
): Promise<readonly (readonly [string | undefined, string])[]> {
    const judge = judging({ ...onlyOf('@spwn/case', text), declared: expecting({ [name]: want }) });
    const rows: (readonly [string | undefined, string])[] = [];
    for (const print of prints.get(words.join(' ')) ?? []) {
        const { errors, exit, output } = ranOf(print);
        // value: a machine in memory answers both streams as one text, as its system's models do.
        const dev = newMachine('dev', compose(undefined, [])).answer(
            output + errors,
            exit,
            ...words,
        );
        const { rows: read } = await judge(background(), dev);
        rows.push(...read.map((row) => [row.have, row.state] as const));
    }
    return rows;
}
