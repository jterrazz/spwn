import { writes } from '../../../../kernel/step/step.ts';
import type { Follow } from './follow.ts';

// value: the package of Debian that gives `cargo` and `rustc` as doors to a toolchain, and brings none.
const rustup = 'rustup';

// invariant: a toolchain is a person's unless the file Spwn leaves in the one it fetched says otherwise. A default, a
// toolchain, one a folder or the environment asks for: any of them is a choice, and Spwn then fetches and changes
// nothing (rustup 1.26 and 1.27 on Ubuntu, 2026-12-23).
const standing = [
    `h=\${RUSTUP_HOME:-$HOME/.rustup}; n=0; t=; s=other`,
    'for d in "$h"/toolchains/*; do { [ -e "$d" ] || [ -L "$d" ]; } && n=$((n+1)) && t=$d; done',
    String.raw`d=$(/usr/bin/sed -n 's/^default_toolchain *= *//p' "$h/settings.toml" 2>/dev/null)`,
    String.raw`o=$(/usr/bin/sed -n '/^\[overrides\]/,$p' "$h/settings.toml" 2>/dev/null | /usr/bin/grep =)`,
    'if [ -n "$RUSTUP_TOOLCHAIN$o" ]; then :',
    'elif [ -z "$d" ] && [ "$n" = 0 ]; then s=lacks',
    `elif [ "$n" = 1 ] && [ ! -L "$t" ] && [ -f "$t/.spwn" ] && [ "$d" = "\\"\${t##*/}\\"" ]; then s=placed; fi`,
].join('\n');

const script = (...lines: readonly string[]): readonly string[] => [
    '/bin/sh',
    '-c',
    [standing, ...lines].join('\n'),
    'rust-toolchain',
];

// value: a toolchain for rustup, whose package answers `cargo` with an error until one is chosen. The file left in it
// also says whether rustup's folder was there before (`kept`) or came with it (`made`), and then goes with it.
export const rusted: Follow = {
    asks: script(
        `[ "$s" != lacks ] || command -v ${rustup} >/dev/null 2>&1 || s=soon`,
        'echo "$s"',
    ),
    back: (plugin) =>
        writes(
            `remove the Rust toolchain Spwn fetched into ~/.rustup for ${plugin}`,
            script(
                '[ "$s" = placed ] || exit 0',
                'read -r w <"$t/.spwn"',
                `${rustup} toolchain uninstall "\${t##*/}" && ${rustup} default none || exit $?`,
                '[ "$w" = made ] || exit 0',
                '/bin/rm -rf "$h/downloads" "$h/tmp" "$h/update-hashes" "$h/settings.toml"',
                '/bin/rmdir "$h/toolchains" "$h" 2>/dev/null',
                ':',
            ),
            '.rustup',
        ),
    gives: ({ names, way }) => way === 'apt' && names.includes(rustup),
    put: (plugin) =>
        writes(
            `fetch Rust's stable toolchain from static.rust-lang.org with rustup for ${plugin}, into ~/.rustup, and make it the default: cargo and rustc need one, and none is chosen there`,
            script(
                '[ "$s" = lacks ] || exit 0',
                'w=kept; [ -e "$h" ] || w=made',
                `${rustup} default stable || exit $?`,
                'for t in "$h"/toolchains/stable-*; do echo "$w" >"$t/.spwn"; done',
            ),
            '.rustup',
        ),
    stays: (plugin) =>
        `${plugin}: ~/.rustup holds a toolchain Spwn did not fetch, or one chosen since, so it stays whole`,
};
