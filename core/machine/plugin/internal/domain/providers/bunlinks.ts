import { writes } from '../../../../../kernel/step/step.ts';
import type { Links } from '../../../contract/provider.ts';
import { said } from './read.ts';

// invariant: Bun puts the commands of its global packages in a folder a login bash does not look in, `~/.bun/bin` unless
// it is told another. A package Spwn installs has a link to each in `~/.local/bin`, which every shell of Spwn and a
// login of Ubuntu look in. A name already in that folder is never replaced (Bun 1.5.0 on Ubuntu 24.04, 2026-12-23).
const folder = '$HOME/.local/bin';

// value: Bun's folder of commands, as Bun names it, in the shell's `b`: empty when it is the folder of the links.
export const bin = `b=$(PATH="$PATH:$HOME/.bun/bin" bun pm bin -g 2>/dev/null) || b=; [ "$b" != "${folder}" ] || b=`;

// value: the package a name asks Bun for, with no version, from the shell's `p` to the same.
const plain = `case \${p#@} in *@*) p=\${p%@*} ;; esac`;

// value: the lines that run `each` for every command of the package `p` that Bun holds, its name in `n`, its link in `l`.
function commands(each: string): string {
    return [
        'for f in "$b"/*; do',
        'case $(/usr/bin/readlink "$f") in */node_modules/"$p"/*) ;; *) continue ;; esac',
        `[ -e "$f" ] || continue; n=\${f##*/}; l="${folder}/$n"`,
        each,
        'done',
    ].join('\n');
}

// value: the lines that link each command of the package the shell's `p` names. A link that is not put fails no install.
export const linking = [
    plain,
    bin,
    '[ -n "$b" ] || exit 0',
    `/bin/mkdir -p "${folder}"`,
    commands('[ -e "$l" ] || [ -L "$l" ] || /bin/ln -s "$f" "$l"'),
    ':',
].join('\n');

// invariant: once a package is gone, a link goes only when it leads to the very place Spwn's leads to and nothing is
// there any more.
export const dropped = [
    `for l in "${folder}"/*; do`,
    '[ -L "$l" ] && [ ! -e "$l" ] || continue',
    `[ "$(/usr/bin/readlink "$l")" != "$b/\${l##*/}" ] || /bin/rm -f "$l"`,
    'done',
    ':',
].join('\n');

// value: the words that print, for each command before `--`, whether another file has its name in the folder, and for
// each package after it whether a command of it has no link. A link into Bun's own packages is one a program made of
// Spwn's at its first run, as agent-browser 0.45.1 does: no other program has the name, and it is left as it is.
const looking = [
    bin,
    '[ -n "$b" ] || exit 0',
    'while [ "$#" -gt 0 ] && [ "$1" != -- ]; do',
    `n=$1; shift; l="${folder}/$n"; [ -e "$l" ] || [ -L "$l" ] || continue`,
    'case $(/usr/bin/readlink "$l") in "$b/$n"|*/.bun/install/global/node_modules/*) ;; *) echo "taken $n" ;; esac',
    'done',
    'shift',
    'for p in "$@"; do',
    commands('[ -e "$l" ] || [ -L "$l" ] || { echo "missing $p"; break; }'),
    'done',
    ':',
].join('\n');

export const links: Links = {
    asks: (held, coming) => ['/bin/sh', '-c', looking, 'bun', ...coming, '--', ...held],
    missing: (output, pkg) => said(output, 'missing').includes(pkg),
    put: (pkg, plugin) =>
        writes(
            `link the commands of ${pkg} in ~/.local/bin for ${plugin}, where a shell finds them`,
            ['/bin/sh', '-c', `p=$1\n${linking}`, 'sh', pkg],
            '.local/bin',
        ),
    taken: (output, command) => said(output, 'taken').includes(command),
};
