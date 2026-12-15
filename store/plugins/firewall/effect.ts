import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the files macOS keeps the firewall's state in, from the root: its network extension's settings.
const state = [
    '/Library/Preferences/com.apple.networkextension.plist',
    '/Library/Preferences/com.apple.networkextension.necp.plist',
] as const;

// value: the folder, from the root, what the admin settings held before Spwn first set them is kept in: root's alone.
const folder = '/var/db/spwn/settings';

// value: the file, from the root, whether the firewall was on before Spwn first turned it on is kept in: `on` or `off`.
const kept = `${folder}/firewall.before`;

// value: the opening of both scripts: the firewall's own program and the kept file, each under the root it is handed,
// `` on a Mac.
function opening(root: string): string {
    return [
        'set -eu',
        `f='${root}/usr/libexec/ApplicationFirewall/socketfilterfw' d='${root}${folder}' b='${root}${kept}'`,
    ].join('\n');
}

// invariant: the first set keeps whether the firewall was on, read from `--getglobalstate` (`State = 0` off, any other
// state on), in a file only root writes, and never writes it again while it is kept; a state it cannot read stops the
// step with nothing set. Then the firewall is turned on, its list of apps allowed left as it is.
function setting(root: string): string {
    return [
        opening(root),
        'if [ ! -e "$b" ]; then',
        '  s=$("$f" --getglobalstate)',
        `  case $s in *'(State = 0)'*) v=off ;; *'(State = '[1-9]')'*) v=on ;; *) printf 'the firewall said no state: %s\\n' "$s" >&2; exit 1 ;; esac`,
        '  /bin/mkdir -p "$d"',
        `  printf '%s\\n' "$v" > "$b.new"; /bin/mv "$b.new" "$b"`,
        'fi',
        '"$f" --setglobalstate on',
    ].join('\n');
}

// invariant: the undo turns the firewall off only where it was off before Spwn first turned it on and still holds
// Spwn's value, `State = 1`: a firewall that was on before is left on, and one he turned off or set to block all since
// is his. Either way what Spwn kept is forgotten; with nothing kept, the firewall is left as it is.
function undoing(root: string): string {
    return [
        opening(root),
        '[ -f "$b" ] || exit 0',
        'if [ "$(/bin/cat "$b")" = off ]; then',
        '  s=$("$f" --getglobalstate)',
        `  case $s in *'(State = 1)'*) "$f" --setglobalstate off ;; esac`,
        'fi',
        '/bin/rm -f "$b"',
    ].join('\n');
}

// invariant: the firewall of macOS is turned on, `socketfilterfw --setglobalstate on`; the undo gives back the state it
// held before Spwn first turned it on. Each step is an admin step by `/bin/sh`'s absolute path, named in the plan with
// its exact script and run only through the authorization the owner gives it by day. `root` is `` on a Mac; the
// proofs hand a folder of theirs.
export function effect(root = ''): Effect {
    return new Effect({
        admin: true,
        name: 'firewall',
        set: (value) => on(root, value),
        summary: 'Whether the firewall of macOS is on.',
        thisMac: true,
        undo: [
            writes(
                'turn the firewall off again where it was off before Spwn turned it on, while it is on',
                ['/bin/sh', '-c', undoing(root)],
                ...state,
                kept,
            ).asRoot(),
        ],
    });
}

function on(root: string, value: string): readonly Step[] {
    if (value !== 'on') {
        throw new Error('it takes `on` alone: take the setting back to turn the firewall off');
    }
    return [
        writes(
            'turn the firewall on, keeping whether it was on before Spwn first turned it on',
            ['/bin/sh', '-c', setting(root)],
            ...state,
            kept,
        ).asRoot(),
    ];
}
