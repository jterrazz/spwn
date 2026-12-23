import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Default } from '../../../../plugin/manifest.ts';
import { ownPath } from './pathed.ts';
import { prelude } from './placed.ts';

const sh = '/bin/sh';

// invariant: the scripts of a default find `defaults` in the system's own folders, as every other script of Spwn's does, so
// one a person keeps first on their PATH never reads or writes in its place. A spec replaces those folders before it runs
// a script, and never runs one whole: the real `defaults` would write the settings of whoever runs the specs.

// value: what one key of a domain holds, as `defaults read-type` names it: one of the four kinds a plugin writes,
// `none` where the key is absent, `other` for a kind no plugin writes (an array, a dictionary, a date, bytes).
export type Held = 'bool' | 'float' | 'int' | 'none' | 'other' | 'string';

// value: a default of a plugin by the path its mark names it by, the domain then the key.
export function defaultAt(given: Pick<Default, 'domain' | 'key'>): string {
    return `${given.domain}/${given.key}`;
}

// value: the shell function that names the kind a key holds, as `Held` says it.
const kind = `kind() { case $(defaults read-type "$1" "$2" 2>/dev/null || :) in "Type is boolean") echo bool;; "Type is integer") echo int;; "Type is float") echo float;; "Type is string") echo string;; "") echo none;; *) echo other;; esac; }`;

// invariant: the defaults are read once per plan, as the user and reading only: each key answered by its kind and, for
// one of the four kinds, the very text `defaults read` prints of it; a machine with no `defaults` answers that alone.
export const reading = [
    ownPath,
    `if ! command -v defaults >/dev/null 2>&1; then printf '\\n==spwn-default== - absent\\n'; exit 0; fi`,
    kind,
    'while [ "$#" -ge 2 ]; do d=$1 k=$2; shift 2',
    'w=$(kind "$d" "$k")',
    `printf '\\n==spwn-default== %s/%s %s\\n' "$d" "$k" "$w"`,
    'case $w in none|other) ;; *) defaults read "$d" "$k" 2>/dev/null || : ;; esac',
    'done',
].join('\n');

// value: the line each key the defaults are read for opens with, in the output of that one read.
export const record = '\n==spwn-default== ';

// value: the line of a mark where what the key held before starts, as `b`: the third, or the second in a mark written
// before the restart line had its place.
const before = `case $(sed -n 2p "$m") in "restarts "*) b=3 ;; *) b=2 ;; esac`;

// invariant: a default is written only over what the plan read (`was`: its kind, and the sha256 of what `defaults read`
// printed of it), so a value he set since stops the step with nothing written. The first time Spwn writes a key, the
// mark keeps what the key held before, its kind then its text, or `none`; a key Spwn wrote before keeps the value its
// mark already says it replaced. After the write the mark says the sha256 of what `defaults read` prints now, which is
// what the next plan, and the taking back, hold the key to, and on its second line the process the default restarts,
// `restarts -` for none, so a taking back with no manifest left restarts it too. A mark written before that line had
// its place (L4b's layout: the header, then what the key held) is read from its second line, since no kind is `restarts`.
const writing = [
    'act=default-write',
    ...prelude,
    kind,
    'd=$1 k=$2 ty=$3 v=$4 m="$HOME/$5" p=$6 s=$7 was=$8 r=$9',
    `command -v defaults >/dev/null 2>&1 || fail "the machine has no defaults: it is no Mac"`,
    'into "$5"',
    'now=$(kind "$d" "$k") cur=',
    'case $now in none|other) ;; *) cur=$(defaults read "$d" "$k" | sum) ;; esac',
    '[ "$now:$cur" = "$was" ] || fail "the default $d $k is no longer what the plan read"',
    `if [ -f "$m" ]; then ${before}; prev=$(tail -n +"$b" "$m")`,
    'elif [ "$now" = none ]; then prev=none',
    `else prev=$(printf '%s\\n' "$now"; defaults read "$d" "$k"); fi`,
    'defaults write "$d" "$k" "-$ty" "$v"',
    'h=$(defaults read "$d" "$k" | sum)',
    `{ printf '%s %s %s default %s/%s\\n' "$p" "$s" "$h" "$d" "$k"; printf 'restarts %s\\n' "$r"; printf '%s\\n' "$prev"; } > "$m"`,
].join('\n');

// invariant: a default is taken back only while its mark, read when the step runs, names the plugin it is taken back
// for and this very key, and only while the key still holds what Spwn wrote: then it is given back the value the mark
// says it held before, or deleted where it held none. A value he set since is his and stays. The mark is forgotten
// either way.
const unwriting = [
    'act=default-unwrite',
    ...prelude,
    kind,
    'd=$1 k=$2 m="$HOME/$3" p=$4',
    '[ -f "$m" ] || exit 0',
    'read -r o _s c w r < "$m" || :',
    '{ [ "$o" = "$p" ] && [ "$w" = default ] && [ "$r" = "$d/$k" ]; } || exit 0',
    before,
    'n=$((b + 1))',
    'if command -v defaults >/dev/null 2>&1; then',
    '  now=$(kind "$d" "$k")',
    '  case $now in none|other) ;; *)',
    '    if [ "$(defaults read "$d" "$k" | sum)" = "$c" ]; then',
    '      case $(sed -n "$b"p "$m") in',
    '        none) defaults delete "$d" "$k" ;;',
    '        bool) if [ "$(sed -n "$n"p "$m")" = 1 ]; then defaults write "$d" "$k" -bool true; else defaults write "$d" "$k" -bool false; fi ;;',
    '        int) defaults write "$d" "$k" -int "$(sed -n "$n"p "$m")" ;;',
    '        float) defaults write "$d" "$k" -float "$(sed -n "$n"p "$m")" ;;',
    '        string) defaults write "$d" "$k" -string "$(tail -n +"$n" "$m")" ;;',
    '      esac',
    '    fi ;;',
    '  esac',
    'fi',
    'rm -f "$m"',
].join('\n');

// value: the file macOS keeps a domain of the user in, from the home.
function plistOf(domain: string): string {
    return `~/Library/Preferences/${domain === 'NSGlobalDomain' ? '.GlobalPreferences' : domain}.plist`;
}

// value: the step that writes one default of a plugin; its words say the domain, the key, the kind and the value,
// which are the plugin's, and what the key held is never drawn.
export function writesDefault(
    owner: { readonly plugin: string; readonly sum: string },
    given: Default,
    at: { readonly mark: string; readonly was: string; readonly over: boolean },
): Step {
    return writes(
        `${owner.plugin}: write the default ${given.domain} ${given.key} as ${given.type} ${JSON.stringify(given.value)}${at.over ? ', over the one Spwn wrote before' : ''}`,
        [
            sh,
            '-c',
            writing,
            'sh',
            given.domain,
            given.key,
            given.type,
            given.value,
            at.mark,
            owner.plugin,
            owner.sum,
            at.was,
            given.restarts ?? '-',
        ],
        plistOf(given.domain),
        `~/${at.mark}`,
    );
}

export function unwritesDefault(
    plugin: string,
    given: { readonly domain: string; readonly key: string; readonly mark: string },
): Step {
    return writes(
        `${plugin}: give the default ${given.domain} ${given.key} back the value it held before Spwn wrote it, while it is as Spwn wrote it`,
        [sh, '-c', unwriting, 'sh', given.domain, given.key, given.mark, plugin],
        plistOf(given.domain),
        `~/${given.mark}`,
    );
}
