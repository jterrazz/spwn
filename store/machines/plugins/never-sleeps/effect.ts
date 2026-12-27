import { Effect, writes } from '@spwn/core/plugin';
import type { Step } from '@spwn/core/plugin';

// value: the file macOS keeps the power settings of the system in, which `pmset` writes.
const power = '/Library/Preferences/com.apple.PowerManagement.plist';

// value: the folder, from the root, what the admin settings held before Spwn first set them is kept in: root's alone.
const folder = '/var/db/spwn/settings';

// value: the file, from the root, the minutes the Mac waited before it slept on each power source before Spwn first
// set it are kept in: a line each, the source as `pmset -g custom` names it (`AC`, `Battery`, `UPS`), then its minutes.
const kept = `${folder}/never-sleeps.before`;

// value: the opening of both scripts: `pmset` and the kept file, each under the root it is handed, `` on a Mac, and
// how the minutes before sleep are read, a line for each power source, from what `pmset -g custom` answered.
function opening(root: string): string {
    return [
        'set -eu',
        `p='${root}/usr/bin/pmset' d='${root}${folder}' b='${root}${kept}'`,
        `slept() { printf '%s\\n' "$1" | /usr/bin/awk '/^[A-Za-z]+ Power:$/ { s = $1 } $1 == "sleep" && s != "" { print s, $2 }'; }`,
    ].join('\n');
}

// invariant: the first set keeps the minutes each power source waited before sleep, in a file only root writes, and
// never writes it again while it is kept; a `pmset` that cannot answer, or whose answer names no source with its
// minutes, stops the step with nothing kept and nothing set, as the firewall's and the restart's do. Then the Mac never
// sleeps on any power source, its display left to sleep as it does.
function setting(root: string): string {
    return [
        opening(root),
        'if [ ! -e "$b" ]; then',
        '  g=$("$p" -g custom)',
        '  c=$(slept "$g")',
        `  printf '%s\\n' "$c" | /usr/bin/awk 'NF != 2 || $2 !~ /^[0-9]+$/ { bad = 1 } END { exit bad || NR == 0 }' || { printf 'pmset said no wait before sleep: %s\\n' "$g" >&2; exit 1; }`,
        '  /bin/mkdir -p "$d"',
        `  printf '%s\\n' "$c" > "$b.new"; /bin/mv "$b.new" "$b"`,
        'fi',
        '"$p" -a sleep 0',
    ].join('\n');
}

// invariant: the undo gives each power source the minutes it waited before Spwn first set it, only while that source
// never sleeps still, as Spwn left it: a Mac that never slept before is left never sleeping, and a wait he set since is
// his. A line that names no source or no minutes is skipped. Either way what Spwn kept is forgotten; with nothing kept,
// the Mac is left as it is.
function undoing(root: string): string {
    return [
        opening(root),
        '[ -f "$b" ] || exit 0',
        'g=$("$p" -g custom)',
        'c=$(slept "$g")',
        'while read -r s v; do',
        '  case $s in AC) o=-c ;; Battery) o=-b ;; UPS) o=-u ;; *) continue ;; esac',
        `  case $v in ''|*[!0-9]*) continue ;; esac`,
        `  n=$(printf '%s\\n' "$c" | /usr/bin/awk -v s="$s" '$1 == s { print $2 }')`,
        '  if [ "$n" = 0 ] && [ "$v" != 0 ]; then "$p" "$o" sleep "$v"; fi',
        'done < "$b"',
        '/bin/rm -f "$b"',
    ].join('\n');
}

// invariant: the Mac never sleeps on every power source, `pmset -a sleep 0`; the undo gives back the wait it held
// before Spwn first set it. Each step is an admin step by `/bin/sh`'s absolute path, named in the plan with its exact
// script and run only through the authorization the owner gives it by day. `root` is `` on a Mac; the proofs hand a
// folder of theirs.
export function effect(root = ''): Effect {
    return new Effect({
        admin: true,
        name: 'never-sleeps',
        set: (value) => never(root, value),
        summary: 'Whether the Mac never sleeps.',
        thisMac: true,
        undo: [
            writes(
                'give the Mac back the wait before it slept, before Spwn kept it awake, while it never sleeps',
                ['/bin/sh', '-c', undoing(root)],
                power,
                kept,
            ).asRoot(),
        ],
    });
}

function never(root: string, value: string): readonly Step[] {
    if (value !== 'on') {
        throw new Error('it takes `on` alone: take the setting back to let the Mac sleep');
    }
    return [
        writes(
            'keep the Mac from ever sleeping, keeping the wait it slept after before Spwn first set it',
            ['/bin/sh', '-c', setting(root)],
            power,
            kept,
        ).asRoot(),
    ];
}
