import { writes } from '../../../../kernel/step/step.ts';
import type { Follow } from './follow.ts';

// value: the package of Debian that gives `cargo` and `rustc` as doors to a toolchain, and brings none.
const rustup = 'rustup';

// invariant: a toolchain is a person's unless the file Spwn leaves in the one it fetched says otherwise. A default, a
// toolchain, one a folder or the environment asks for: any of them is a choice, and Spwn then fetches and changes
// nothing. The file is first beside the toolchains, from before the fetch to its end: while it is there and nothing was
// chosen, a toolchain that is there is what a fetch cut midway left (rustup 1.26 and 1.27 on Ubuntu, 2026-12-23).
const standing = [
    `h=\${RUSTUP_HOME:-$HOME/.rustup}; n=0; t=; s=other`,
    'for d in "$h"/toolchains/*; do { [ -e "$d" ] || [ -L "$d" ]; } && n=$((n+1)) && t=$d; done',
    String.raw`d=$(/usr/bin/sed -n 's/^default_toolchain *= *//p' "$h/settings.toml" 2>/dev/null)`,
    String.raw`o=$(/usr/bin/sed -n '/^\[overrides\]/,$p' "$h/settings.toml" 2>/dev/null | /usr/bin/grep =)`,
    `begun() { [ -f "$h/.spwn" ] && { [ "$n" = 0 ] || { [ "$n" = 1 ] && [ ! -L "$t" ] && [ "$t" != "\${t#"$h"/toolchains/stable-}" ]; }; }; }`,
    'if [ -n "$RUSTUP_TOOLCHAIN$o" ]; then :',
    'elif [ -z "$d" ] && begun; then s=cut',
    'elif [ -z "$d" ] && [ "$n" = 0 ]; then s=lacks',
    `elif [ "$n" = 1 ] && [ ! -L "$t" ] && [ -f "$t/.spwn" ] && [ "$d" = "\\"\${t##*/}\\"" ]; then s=placed`,
    `else s=mute; d=\${d#?}; d=\${d%?}`,
    'for f in "$h/toolchains/$d"*; do [ -z "$d" ] || { [ ! -L "$f" ] && [ ! -x "$f/bin/cargo" ]; } || s=other; done; fi',
].join('\n');

const script = (...lines: readonly string[]): readonly string[] => [
    '/bin/sh',
    '-c',
    [standing, ...lines].join('\n'),
    'rust-toolchain',
];

const found = `command -v ${rustup} >/dev/null 2>&1`;

// value: a toolchain for rustup, whose package answers `cargo` with an error until one is chosen. The file left in it
// also says whether rustup's folder was there before (`kept`) or came with it (`made`), and then goes with it. A fetch
// cut midway is begun again from nothing, since rustup takes the folder it left for a whole toolchain.
export const rusted: Follow = {
    asks: script(
        `case $s in lacks) ${found} || s=soon ;; placed) ${found} || s=lone ;; esac`,
        'echo "$s"',
    ),
    back: (plugin) =>
        writes(
            `remove the Rust toolchain Spwn fetched into ~/.rustup for ${plugin}`,
            script(
                'case $s in',
                `placed) ${found} || exit 0`,
                'read -r w <"$t/.spwn"',
                `${rustup} toolchain uninstall "\${t##*/}" && ${rustup} default none || exit $? ;;`,
                'cut) read -r w <"$h/.spwn"',
                '{ [ "$n" = 0 ] || /bin/rm -rf "$t"; } && /bin/rm -f "$h/.spwn" || exit $? ;;',
                '*) exit 0 ;;',
                'esac',
                '[ "$w" = made ] || exit 0',
                '/bin/rm -rf "$h/downloads" "$h/tmp" "$h/update-hashes" "$h/settings.toml"',
                '/bin/rmdir "$h/toolchains" "$h" 2>/dev/null',
                ':',
            ),
            '.rustup',
        ),
    gives: ({ names, way }) => way === 'apt' && names.includes(rustup),
    met: (plugin, state) =>
        state === 'mute'
            ? `${plugin}: ~/.rustup holds a toolchain Spwn did not fetch, or a default that is not there, so cargo does not answer and Spwn changes nothing. Run \`rustup toolchain list\`, then \`rustup default <one of them>\`, or \`rustup toolchain uninstall\` one that is broken`
            : undefined,
    put: (plugin) =>
        writes(
            `fetch Rust's stable toolchain from static.rust-lang.org with rustup for ${plugin}, into ~/.rustup, and make it the default: cargo and rustc need one, and none is chosen there`,
            script(
                'if [ "$s" = cut ]; then { [ "$n" = 0 ] || /bin/rm -rf "$t"; } && s=lacks || exit $?',
                'elif [ "$s" = lacks ]; then w=kept; [ -e "$h" ] || w=made',
                '/bin/mkdir -p "$h" && echo "$w" >"$h/.spwn" || exit $?; fi',
                '[ "$s" = lacks ] || exit 0',
                `${rustup} default stable || exit $?`,
                'for t in "$h"/toolchains/stable-*; do /bin/mv "$h/.spwn" "$t/.spwn" || exit $?; done',
            ),
            '.rustup',
        ),
    stays: (plugin, state) => {
        if (state === 'lone') {
            return `${plugin}: rustup is no longer there to take back the Rust toolchain Spwn fetched, so ~/.rustup stays whole. Delete that folder yourself if you no longer want it`;
        }
        return state === 'other' || state === 'mute'
            ? `${plugin}: ~/.rustup holds a toolchain Spwn did not fetch, or one chosen since, so it stays whole`
            : undefined;
    },
};
