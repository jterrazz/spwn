import { writes } from '../../../../../kernel/step/step.ts';
import type { Links } from '../../../contract/provider.ts';
import { said } from './read.ts';

// invariant: Bun puts the commands of its global packages in a folder a login bash does not look in, `~/.bun/bin` unless
// it is told another. A package Spwn installs has a file for each in `~/.local/bin`, which every shell of Spwn and a
// login of Ubuntu look in: a few words that run Bun's own. It is no link, since a program may lead a link it was started
// by elsewhere, as agent-browser 0.45.1 does at its first run, and nothing then says whose it is. A name already in that
// folder is never replaced (Bun 1.5.0 on Ubuntu 24.04, 2026-12-23).
const folder = '$HOME/.local/bin';

// value: Bun's folder of commands, as Bun names it, in the shell's `b`: empty when it is the folder of the links.
export const bin = `b=$(PATH="$PATH:$HOME/.bun/bin" bun pm bin -g 2>/dev/null) || b=; [ "$b" != "${folder}" ] || b=`;

// value: the file of the command `n`, and whether the one at `l` is Spwn's: that very file, or the link an engine before
// it placed, still pointing where it put it.
const ours = [
    String.raw`door() { printf '#!/bin/sh\n# Spwn runs here a command Bun installed.\nexec %s%s%s "$@"\n' "'" "$b/$n" "'"; }`,
    'mine() { if [ -L "$l" ]; then [ "$(/usr/bin/readlink "$l")" = "$b/$n" ]; else [ -f "$l" ] && door | /usr/bin/cmp -s - "$l"; fi; }',
].join('\n');

// value: the lines that put that file, whole and never over another; none for a folder its words cannot name.
const placing = [
    `[ -e "$l" ] || [ -L "$l" ] || case $b/$n in *"'"*) ;; *)`,
    `t=$(/usr/bin/mktemp "${folder}/.spwn.XXXXXX") && door >"$t" && /bin/chmod 755 "$t" && /bin/ln "$t" "$l"`,
    '[ -z "$t" ] || /bin/rm -f "$t" ;; esac',
].join('\n');

// value: the package a name asks Bun for, with no version, from the shell's `p` to the same.
const plain = `case \${p#@} in *@*) p=\${p%@*} ;; esac`;

// value: the lines that run `each` for every command of the package `p` that Bun holds, its name in `n`, its file in `l`.
function commands(each: string): string {
    return [
        'for f in "$b"/*; do',
        'case $(/usr/bin/readlink "$f") in */node_modules/"$p"/*) ;; *) continue ;; esac',
        `[ -e "$f" ] || continue; n=\${f##*/}; l="${folder}/$n"`,
        each,
        'done',
    ].join('\n');
}

// value: the lines that link each command of the package the shell's `p` names. A file that is not put fails no install.
export const linking = [
    plain,
    bin,
    '[ -n "$b" ] || exit 0',
    ours,
    `/bin/mkdir -p "${folder}"`,
    commands(placing),
    ':',
].join('\n');

// invariant: once a package is gone, a file goes only when it is the very one Spwn placed and what it runs is gone too.
export const dropped = [
    ours,
    `for l in "${folder}"/*; do n=\${l##*/}`,
    '[ -e "$b/$n" ] || ! mine || /bin/rm -f "$l"',
    'done',
    ':',
].join('\n');

// value: the words that print, for each command before `--`, whether another file has its name in the folder, and for
// each package after it whether a command of it has none. A link into Bun's own packages is one a program made of
// Spwn's at its first run, as agent-browser 0.45.1 does: no other program has the name, and it is left as it is.
const looking = [
    bin,
    '[ -n "$b" ] || exit 0',
    ours,
    'while [ "$#" -gt 0 ] && [ "$1" != -- ]; do',
    `n=$1; shift; l="${folder}/$n"; [ -e "$l" ] || [ -L "$l" ] || continue`,
    'mine || case $(/usr/bin/readlink "$l") in */.bun/install/global/node_modules/*) ;; *) echo "taken $n" ;; esac',
    'done',
    'shift',
    'for p in "$@"; do',
    commands('[ -e "$l" ] || [ -L "$l" ] || { echo "missing $p"; break; }'),
    'done',
    ':',
].join('\n');

// value: the words that print each command of the packages given whose file in the folder is not the one Spwn placed.
const leaving = [
    bin,
    '[ -n "$b" ] || exit 0',
    ours,
    'for p in "$@"; do',
    commands('{ [ ! -e "$l" ] && [ ! -L "$l" ]; } || mine || echo "left $n"'),
    'done',
    ':',
].join('\n');

export const links: Links = {
    asks: (held, coming) => ['/bin/sh', '-c', looking, 'bun', ...coming, '--', ...held],
    left: {
        asks: (pkgs) => ['/bin/sh', '-c', leaving, 'bun', ...pkgs],
        names: (output) => said(output, 'left'),
    },
    missing: (output, pkg) => said(output, 'missing').includes(pkg),
    put: (pkg, plugin) =>
        writes(
            `link the commands of ${pkg} in ~/.local/bin for ${plugin}, where a shell finds them`,
            ['/bin/sh', '-c', `p=$1\n${linking}`, 'sh', pkg],
            '.local/bin',
        ),
    taken: (output, command) => said(output, 'taken').includes(command),
};
