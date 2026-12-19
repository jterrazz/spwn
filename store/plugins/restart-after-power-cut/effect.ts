import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the file macOS keeps the power settings of the system in, where the restart after a power cut is kept.
const power = '/Library/Preferences/com.apple.PowerManagement.plist';

// value: the folder, from the root, what the admin settings held before Spwn first set them is kept in: root's alone.
const folder = '/var/db/spwn/settings';

// value: the file, from the root, whether the Mac restarted after a power cut before Spwn first set it is kept in: `on`
// or `off`.
const kept = `${folder}/restart-after-power-cut.before`;

// value: the opening of both scripts: `systemsetup` and the kept file, each under the root it is handed, `` on a Mac.
function opening(root: string): string {
    return [
        'set -eu',
        `y='${root}/usr/sbin/systemsetup' d='${root}${folder}' b='${root}${kept}'`,
    ].join('\n');
}

// invariant: the first set keeps whether the Mac restarted after a cut, read from `-getrestartpowerfailure`, in a file
// only root writes, and never writes it again while it is kept. A Mac that answers neither `On` nor `Off`, a virtual
// one among them (`Not supported on this machine`), stops the step with what it said and nothing set or kept. Then the
// Mac restarts after a cut.
function setting(root: string): string {
    return [
        opening(root),
        'if [ ! -e "$b" ]; then',
        '  s=$("$y" -getrestartpowerfailure)',
        `  case $s in *': On') v=on ;; *': Off') v=off ;; *) printf '%s\\n' "$s" >&2; exit 1 ;; esac`,
        '  /bin/mkdir -p "$d"',
        `  printf '%s\\n' "$v" > "$b.new"; /bin/mv "$b.new" "$b"`,
        'fi',
        '"$y" -setrestartpowerfailure on',
    ].join('\n');
}

// invariant: the undo turns the restart off only where it was off before Spwn first set it and is on still: a Mac that
// restarted before is left so, and one he turned off since is his. Either way what Spwn kept is forgotten; with nothing
// kept, the Mac is left as it is.
function undoing(root: string): string {
    return [
        opening(root),
        '[ -f "$b" ] || exit 0',
        'if [ "$(/bin/cat "$b")" = off ]; then',
        '  s=$("$y" -getrestartpowerfailure)',
        `  case $s in *': On') "$y" -setrestartpowerfailure off ;; esac`,
        'fi',
        '/bin/rm -f "$b"',
    ].join('\n');
}

// invariant: the Mac starts again by itself once the power comes back, `systemsetup -setrestartpowerfailure on`; the
// undo gives back what it did before Spwn first set it. Each step is an admin step by `/bin/sh`'s absolute path, named
// in the plan with its exact script and run only through the authorization the owner gives it by day. `root` is `` on
// a Mac; the proofs hand a folder of theirs.
export function effect(root = ''): Effect {
    return new Effect({
        admin: true,
        name: 'restart-after-power-cut',
        set: (value) => restart(root, value),
        summary: 'Whether the Mac starts again by itself after a power cut.',
        thisMac: true,
        undo: [
            writes(
                'leave the Mac off after a power cut again where it was before Spwn set it, while it restarts',
                ['/bin/sh', '-c', undoing(root)],
                power,
                kept,
            ).asRoot(),
        ],
    });
}

function restart(root: string, value: string): readonly Step[] {
    if (value !== 'on') {
        throw new Error(
            'it takes `on` alone: take the setting back to leave the Mac off after a cut',
        );
    }
    return [
        writes(
            'start the Mac again by itself after a power cut, keeping what it did before Spwn first set it',
            ['/bin/sh', '-c', setting(root)],
            power,
            kept,
        ).asRoot(),
    ];
}
