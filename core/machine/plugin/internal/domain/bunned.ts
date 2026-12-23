import { writes } from '../../../../kernel/step/step.ts';
import { leftThere, takenBy } from './follow.ts';
import type { Follow } from './follow.ts';

// invariant: Bun's maker puts it in `~/.bun/bin`, which a login bash does not look in, and Spwn edits no startup file of
// a shell. On Linux the Bun Spwn's plugin gives has a link in `~/.local/bin`, as the tools of mise have. A name already
// there is never replaced, and the link goes only while it still points where Spwn put it (Ubuntu 24.04, 2026-12-23).
const standing = [
    'f="$HOME/.bun/bin/bun"; l="$HOME/.local/bin/bun"; s=lacks',
    'if [ -e "$l" ] || [ -L "$l" ]; then',
    's=other; [ "$(/usr/bin/readlink "$l")" != "$f" ] || s=placed',
    'elif [ ! -x "$f" ]; then s=soon; fi',
].join('\n');

const script = (...lines: readonly string[]): readonly string[] => [
    '/bin/sh',
    '-c',
    [standing, ...lines].join('\n'),
    'bun-link',
];

export const bunned: Follow = {
    asks: script('echo "$s"'),
    back: (plugin) =>
        writes(
            `take back the link ~/.local/bin/bun Spwn placed for ${plugin}; Bun itself stays in ~/.bun`,
            script('[ "$s" != placed ] || /bin/rm -f "$l"'),
            '.local/bin',
        ),
    gives: ({ manages, way }) => way === 'script' && manages.includes('bun'),
    met: (plugin, state) => (state === 'other' ? takenBy(plugin, 'bun') : undefined),
    put: (plugin) =>
        writes(
            `link bun in ~/.local/bin for ${plugin}, where a shell finds it`,
            script(
                '[ "$s" = lacks ] || exit 0',
                '/bin/mkdir -p "$HOME/.local/bin" && /bin/ln -s "$f" "$l"',
            ),
            '.local/bin',
        ),
    stays: (plugin, state) => (state === 'other' ? leftThere(plugin, 'bun') : undefined),
};
