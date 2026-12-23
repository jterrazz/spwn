import { writes } from '../../../../../kernel/step/step.ts';
import type { Links } from '../../../contract/provider.ts';
import { pinning, toolOf } from './misefile.ts';

// invariant: mise gives each command of its tools a shim, in a folder that is on no PATH, a person's or Spwn's. A tool
// Spwn installs has a link to each of its shims in `~/.local/bin`, which is on both. The link is to the shim and not to
// the program: mise reads the name it is called by, so an update moves nothing and the version a project asks is the one
// that runs. A name already in that folder is never replaced (mise 2026.12.15 on Ubuntu 24.04, 2026-12-22).
const folder = '$HOME/.local/bin';

// value: mise's folder of shims, as mise names it, in the shell's `s`.
const shims = String.raw`s=$(mise -C / doctor --json 2>/dev/null | /usr/bin/sed -n 's/^ *"shims": "\([^"]*\)".*/\1/p')`;

// value: the commands a tool gives, as mise names them, one a line; none from a mise that cannot say them.
function commands(asked: string): string {
    return `$(mise -C / bin-paths --bin-names "${asked}" 2>/dev/null)`;
}

// value: the lines that link each command of a tool, once mise holds it. A link that is not put fails no install.
export function linking(asked: string): string {
    return [
        shims,
        `/bin/mkdir -p "${folder}"`,
        `for n in ${commands(asked)}; do l="${folder}/$n"`,
        '[ ! -e "$s/$n" ] || [ -e "$l" ] || [ -L "$l" ] || /bin/ln -s "$s/$n" "$l"',
        'done',
        ':',
    ].join('\n');
}

// value: the line that keeps the commands of a tool about to go, in the shell's `o`.
export function leaving(asked: string): string {
    return `${shims}; o=${commands(asked)}`;
}

// invariant: a link goes only while it still points where Spwn put it; when the tool stays on the machine (`stays`), only
// once the shim it points to is gone.
export function dropped(stays: boolean): string {
    return [
        `for n in $o; do l="${folder}/$n"`,
        `[ "$(/usr/bin/readlink "$l")" != "$s/$n" ] || ${stays ? '[ -e "$l" ] || ' : ''}/bin/rm -f "$l"`,
        'done',
        ':',
    ].join('\n');
}

// value: the words that print, for each command before `--`, whether another file has its name in the folder, and for
// each package after it that Spwn's own file pins, whether a command of it has no link.
const looking = [
    shims,
    'while [ "$#" -gt 0 ] && [ "$1" != -- ]; do',
    `n=$1; shift; l="${folder}/$n"`,
    '{ [ ! -e "$l" ] && [ ! -L "$l" ]; } || [ "$(/usr/bin/readlink "$l")" = "$s/$n" ] || echo "taken $n"',
    'done',
    'shift',
    '[ "$#" -gt 0 ] || exit 0',
    'for t in "$@"; do',
    pinning,
    '[ -n "$v" ] || continue',
    `for n in ${commands('$t@$v')}; do l="${folder}/$n"`,
    '[ -e "$s/$n" ] && [ ! -e "$l" ] && [ ! -L "$l" ] && { echo "missing $t"; break; }',
    'done',
    'done',
    ':',
].join('\n');

function said(output: string, word: string): readonly string[] {
    return output
        .split('\n')
        .filter((line) => line.startsWith(`${word} `))
        .map((line) => line.slice(word.length + 1));
}

export const links: Links = {
    asks: (held, coming) => [
        '/bin/sh',
        '-c',
        looking,
        'mise',
        ...coming,
        '--',
        ...held.map(toolOf),
    ],
    missing: (output, pkg) => said(output, 'missing').includes(toolOf(pkg)),
    put: (pkg, plugin) =>
        writes(
            `link the commands of ${pkg} in ~/.local/bin for ${plugin}, where a shell finds them`,
            ['/bin/sh', '-c', `t=$1; ${pinning}\n${linking('$t@$v')}`, 'sh', toolOf(pkg)],
            '.local/bin',
        ),
    taken: (output, command) => said(output, 'taken').includes(command),
};
