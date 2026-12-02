import type { Modelled, Running } from './programs.ts';

// value: what a line of a script answers once done: `on` to the next line, or the code the script ends with.
type Step = (running: Running) => Promise<'on' | number>;

// value: one line a laid script may hold, the way it is written, whether it ends the script, and what it does when the
// script reaches it; `undefined` when what it holds is outside what a case proves.
type Form = readonly [
    RegExp,
    (found: RegExpExecArray, before: readonly Line[]) => Line | undefined,
];

// value: a line of a script read: what it does, and whether it is the read loop or the script's last word.
interface Line {
    readonly kind: 'ends' | 'loop' | 'on';
    readonly step: Step;
}

const decoder = new TextDecoder('utf-8', { fatal: true });

const newline = 10;

// value: the names the shells a system runs as `/bin/sh` set themselves (dash on Linux, bash in its POSIX mode on
// macOS), whatever the environment hands them: a case proves a name only where the environment alone decides it.
const shellNames = new Set([
    'EPOCHREALTIME',
    'EPOCHSECONDS',
    'EUID',
    'GROUPS',
    'HOSTNAME',
    'HOSTTYPE',
    'IFS',
    'LINENO',
    'MACHTYPE',
    'MAILCHECK',
    'OPTERR',
    'OPTIND',
    'OSTYPE',
    'PATH',
    'PIPESTATUS',
    'POSIXLY_CORRECT',
    'PPID',
    'PS1',
    'PS2',
    'PS4',
    'PWD',
    'RANDOM',
    'SECONDS',
    'SHELL',
    'SHELLOPTS',
    'SHLVL',
    'SRANDOM',
    'UID',
    '_',
]);

// invariant: a text a case proves is said as it is: ASCII with no NUL byte, starting with no dash, which `printf`
// would read as an option.
function plain(text: string): boolean {
    return !text.startsWith('-') && /^[\u0001-\u007F]*$/u.test(text);
}

// value: `while IFS= read -r line || [ -n "$line" ]; do printf '%s' "$line"; done`: every line of the input said
// without its end, the last one too when no end closes it.
async function readLines(running: Running): Promise<'on'> {
    for (let chunk = await running.read(); chunk !== undefined; chunk = await running.read()) {
        const line = chunk.filter((byte) => byte !== newline);
        if (line.length > 0) {
            await running.say(line);
        }
    }
    return 'on';
}

// value: `while :; do printf '<text>'; done`: the text said again and again, until the program is ended.
async function flood(running: Running, text: string): Promise<never> {
    for (;;) {
        await running.say(text);
    }
}

function said(text: string, step: Step): Line | undefined {
    return plain(text) ? { kind: 'on', step } : undefined;
}

function named(name: string, before: readonly Line[]): Line | undefined {
    if (
        shellNames.has(name) ||
        name.startsWith('BASH') ||
        (name === 'line' && before.some((each) => each.kind === 'loop'))
    ) {
        return undefined;
    }
    return {
        kind: 'on',
        step: async (running) => {
            await running.say(
                Object.hasOwn(running.environment, name)
                    ? (running.environment[name] ?? '')
                    : 'unset',
            );
            return 'on';
        },
    };
}

// value: the lines a kernel case proves a laid script may hold, each whole, its newline included.
const forms: readonly Form[] = [
    [
        /printf '%s' '(?<text>[^']*)' >&2\n/uy,
        (found) => {
            const text = found.groups?.text ?? '';
            return said(text, async (running) => {
                await running.complain(text);
                return 'on';
            });
        },
    ],
    [
        /printf '%s' '(?<text>[^']*)'\n/uy,
        (found) => {
            const text = found.groups?.text ?? '';
            return said(text, async (running) => {
                await running.say(text);
                return 'on';
            });
        },
    ],
    [
        /printf '%s' "\$\{(?<name>[A-Za-z_]\w*)-unset\}"\n/uy,
        (found, before) => named(found.groups?.name ?? '', before),
    ],
    [
        /while IFS= read -r line \|\| \[ -n "\$line" \]; do printf '%s' "\$line"; done\n/uy,
        () => ({ kind: 'loop', step: readLines }),
    ],
    [
        /while :; do printf '(?<text>[^'%\\]+)'; done\n/uy,
        (found) => {
            const text = found.groups?.text ?? '';
            return said(text, async (running) => await flood(running, text));
        },
    ],
    [
        /kill -INT \$\$\n/uy,
        () => ({ kind: 'on', step: async (running) => await running.raise('SIGINT') }),
    ],
    [
        /exit (?<code>25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\n/uy,
        (found) => ({
            kind: 'ends',
            step: async () => await Promise.resolve(Number(found.groups?.code)),
        }),
    ],
];

const shebang = '#!/bin/sh\n';

function lineAt(
    text: string,
    at: number,
    before: readonly Line[],
): readonly [Line, number] | undefined {
    for (const [pattern, line] of forms) {
        pattern.lastIndex = at;
        const found = pattern.exec(text);
        if (found !== null) {
            const read = line(found, before);
            return read === undefined ? undefined : [read, pattern.lastIndex];
        }
    }
    return undefined;
}

function textOf(bytes: readonly number[]): string | undefined {
    try {
        return decoder.decode(Uint8Array.from(bytes));
    } catch {
        return undefined;
    }
}

// value: the lines of a laid script, each of a form a case proves, its last the one that ends it; none otherwise.
function linesOf(text: string): readonly Line[] | undefined {
    const lines: Line[] = [];
    for (let at = shebang.length; at < text.length;) {
        const next = lineAt(text, at, lines);
        if (next === undefined) {
            return undefined;
        }
        lines.push(next[0]);
        at = next[1];
    }
    return lines.at(-1)?.kind === 'ends' ? lines : undefined;
}

// invariant: a laid file runs as a script only when its text is UTF-8, `#!/bin/sh`, then lines of the forms a kernel
// case proves, each whole, the last an `exit` of 0 to 255 written plainly; any other text is no script the machine
// models.
export function scripted(bytes: readonly number[]): Modelled | undefined {
    const text = textOf(bytes);
    if (text?.startsWith(shebang) !== true) {
        return undefined;
    }
    const lines = linesOf(text);
    if (lines === undefined) {
        return undefined;
    }
    return async (running) => {
        for (const { step } of lines) {
            const code = await step(running);
            if (code !== 'on') {
                return code;
            }
        }
        return 0;
    };
}
