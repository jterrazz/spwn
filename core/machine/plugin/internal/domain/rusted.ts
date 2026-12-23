import { writes } from '../../../../kernel/step/step.ts';
import type { Follow } from './follow.ts';

// value: the package of Debian that gives `cargo` and `rustc` as doors to a toolchain, and brings none.
const rustup = 'rustup';

// invariant: a toolchain is a person's unless the file Spwn leaves in the one it fetched says otherwise, and it leaves it
// only in one whose `cargo` and `rustc` answered. Spwn fetches into a folder of its own, `.spwn`, never among the
// toolchains: what a fetch cut midway leaves is there, so no toolchain is ever judged by how whole it looks. A default,
// a toolchain, one a folder or the environment asks for: any of them is a choice, and Spwn then changes nothing. So is no
// default over the toolchain Spwn placed, `rustup default none`: a step killed before it chose leaves its folder in
// `.spwn`, and one that chose writes so in the file it left. With neither, an older Spwn placed it, and nothing tells a
// default taken away from one rustup refused: that is said as it is, and left to the person.
const standing = [
    `h=\${RUSTUP_HOME:-$HOME/.rustup}`,
    'look() { n=0; t=; s=other',
    'for d in "$h"/toolchains/*; do { [ -e "$d" ] || [ -L "$d" ]; } && n=$((n+1)) && t=$d; done',
    String.raw`d=$(/usr/bin/sed -n 's/^default_toolchain *= *//p' "$h/settings.toml" 2>/dev/null)`,
    String.raw`o=$(/usr/bin/sed -n '/^\[overrides\]/,$p' "$h/settings.toml" 2>/dev/null | /usr/bin/grep =)`,
    'if [ -n "$RUSTUP_TOOLCHAIN$o" ]; then :',
    'elif [ -z "$d" ] && [ "$n" = 0 ]; then s=lacks; [ ! -d "$h/.spwn" ] || s=cut',
    `elif [ "$n" = 1 ] && [ ! -L "$t" ] && [ -f "$t/.spwn" ] && [ "\${d:-\\"\${t##*/}\\"}" = "\\"\${t##*/}\\"" ]; then`,
    's=placed; [ -n "$d" ] || { s=untold; ! /usr/bin/grep -qx chosen "$t/.spwn" || s=unset; [ ! -d "$h/.spwn" ] || s=cut; }',
    `else s=mute; d=\${d#?}; d=\${d%?}`,
    'for f in "$h/toolchains/$d"*; do [ -z "$d" ] || { [ ! -L "$f" ] && [ ! -x "$f/bin/cargo" ]; } || s=other; done; fi; }',
    'look',
].join('\n');

const script = (...lines: readonly string[]): readonly string[] => [
    '/bin/sh',
    '-c',
    [standing, ...lines].join('\n'),
    'rust-toolchain',
];

const found = `command -v ${rustup} >/dev/null 2>&1`;

// value: whether rustup's folder came with Spwn's own, which then goes with it (`made`), or was there before (`kept`).
// The folder of a fetch says it in its name, since a `cargo` typed after that fetch was killed writes settings there.
const word =
    'w=kept; [ -e "$h" ] || w=made; for o in "$h"/.spwn/made.*; do [ ! -e "$o" ] || w=made; done';

// invariant: a step killed once its toolchain stands leaves the folders of its fetch, which the step that ends it takes
// back: only one named by Spwn for a process that is gone, of what a fetch writes there alone, then the folder if it is
// empty. Anything else in it keeps it, and none of this ever fails the step.
const swept = [
    'swept() {',
    'for o in "$h"/.spwn/made.* "$h"/.spwn/kept.* "$h"/toolchains/.spwn.*; do',
    `case \${o##*.} in ''|*[!0-9]*) continue ;; esac`,
    `if [ -L "$o" ] || [ ! -d "$o" ] || [ ! -O "$o" ] || kill -0 "\${o##*.}" 2>/dev/null; then continue; fi`,
    'case $o in "$h"/.spwn/*) /bin/rm -rf "$o/downloads" "$o/tmp" "$o/update-hashes" "$o/settings.toml"; /bin/rmdir "$o/toolchains" 2>/dev/null ;; esac',
    '/bin/rmdir "$o" 2>/dev/null; done',
    '/bin/rmdir "$h/.spwn" 2>/dev/null; :; }',
].join('\n');

// value: a toolchain for rustup, whose package answers `cargo` with an error until one is chosen. It joins the others
// whole, in one rename, and only if none was chosen while it was fetched. The toolchains may be on another disk, where a
// move is a copy, so it is first moved beside them under a hidden name of Spwn's, which no look counts. A fetch that fails clears its own folder; the
// next one clears that of a fetch that was killed, by the process that named it. From the rename to the default the
// folder stays whatever ends the step, since it alone tells a default never chosen from one taken away.
export const rusted: Follow = {
    asks: script(
        `case $s$n in lacks*) ${found} || s=soon ;; placed*|unset*|untold*|cut1) ${found} || s=lone ;; esac`,
        'echo "$s"',
    ),
    back: (plugin) =>
        writes(
            `remove the Rust toolchain Spwn fetched into ~/.rustup for ${plugin}`,
            script(
                'case $s$n in',
                `placed*|unset*|untold*|cut1) ${found} || exit 0`,
                'read -r w <"$t/.spwn"',
                `${rustup} toolchain uninstall "\${t##*/}" && ${rustup} default none || exit $? ;;`,
                `cut0) ${word} ;;`,
                '*) exit 0 ;;',
                'esac',
                '/bin/rm -rf "$h/.spwn" "$h"/toolchains/.spwn.*',
                '[ "$w" = made ] || exit 0',
                '/bin/rm -rf "$h/downloads" "$h/tmp" "$h/update-hashes" "$h/settings.toml"',
                '/bin/rmdir "$h/toolchains" "$h" 2>/dev/null',
                ':',
            ),
            '.rustup',
        ),
    gives: ({ names, way }) => way === 'apt' && names.includes(rustup),
    met: (plugin, state) => {
        if (state === 'unset') {
            return `${plugin}: rustup has no default toolchain, as you chose, so cargo does not answer everywhere and Spwn changes nothing. Run \`rustup default stable\` to choose one again`;
        }
        if (state === 'untold') {
            return `${plugin}: rustup has no default toolchain, so cargo does not answer everywhere. Spwn cannot tell whether you chose that or rustup refused one, so it changes nothing. Run \`rustup default stable\` to choose one`;
        }
        return state === 'mute'
            ? `${plugin}: ~/.rustup holds a toolchain Spwn did not fetch and no default that works, so cargo does not answer everywhere and Spwn changes nothing. Run \`rustup toolchain list\`, then \`rustup default <one of them>\`, or \`rustup toolchain uninstall\` one that is broken`
            : undefined;
    },
    put: (plugin) =>
        writes(
            `fetch Rust's stable toolchain from static.rust-lang.org with rustup for ${plugin}, into ~/.rustup, and make it the default: cargo and rustc need one, and none is chosen there`,
            script(
                '[ "$s" != cut ] || s=lacks',
                '[ "$s" = lacks ] || exit 0',
                swept,
                `if [ "$n" = 1 ]; then ${rustup} default "\${t##*/}" || exit $?; echo chosen >>"$t/.spwn"; swept; exit 0; fi`,
                word,
                `for o in "$h"/.spwn/* "$h"/toolchains/.spwn.*; do kill -0 "\${o##*.}" 2>/dev/null || /bin/rm -rf "$o"; done`,
                'own=$h/.spwn/$w.$$ by=$h/toolchains/.spwn.$$',
                'clear() { /bin/rm -rf "$own" "$by"; /bin/rmdir "$h/.spwn" 2>/dev/null; [ "$w" = kept ] || /bin/rmdir "$h/toolchains" "$h" 2>/dev/null; }',
                `trap 'e=$?; clear; exit $e' EXIT; trap 'exit 143' HUP INT TERM`,
                '/bin/rm -rf "$own"; /bin/mkdir -p "$own" || exit $?',
                '[ ! -f "$h/settings.toml" ] || /bin/cp "$h/settings.toml" "$own/settings.toml" || exit $?',
                `RUSTUP_HOME=$own ${rustup} default stable || exit $?`,
                'for new in "$own"/toolchains/*; do :; done',
                '"$new/bin/cargo" --version && "$new/bin/rustc" --version && echo "$w" >"$new/.spwn" || exit $?',
                '/bin/mkdir -p "$by" && /bin/mv "$new" "$by/" || exit $?',
                'look; [ "$s$n" = cut0 ] || exit 0',
                'trap - EXIT',
                `/bin/mv "$by/\${new##*/}" "$h/toolchains/" || { e=$?; clear; exit $e; }`,
                `${rustup} default "\${new##*/}" || exit $?`,
                `echo chosen >>"$h/toolchains/\${new##*/}/.spwn"; clear; :`,
            ),
            '.rustup',
        ),
    stays: (plugin, state) => {
        if (state === 'lone') {
            return `${plugin}: rustup is no longer there to take back the Rust toolchain Spwn fetched, so ~/.rustup stays whole. Delete that folder yourself if you no longer want it`;
        }
        return state === 'other' || state === 'mute'
            ? `${plugin}: ~/.rustup holds a toolchain Spwn did not fetch, or one chosen since, so it stays whole. A folder ~/.rustup/.spwn, if there, is a fetch of Spwn cut midway: you can delete it`
            : undefined;
    },
};
