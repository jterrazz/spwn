import { ownGit } from '../../../../engine/system/contract/chosen.ts';
import { mounts } from '../../../../kernel/step/mounts.ts';
import { fetchingFolder, fetchingSkill, signingIn } from './cloned.ts';
import { keeping, skillMark, untellable } from './kept.ts';
import { ownPath } from './pathed.ts';

// invariant: a folder of a skill goes only while nothing is mounted in it, for its removal would reach what is. A fetch may
// come between the first look and the removal, so the mounts are read again right before it.
const unmounted = [
    mounts,
    `free() { mounted "$1" || { echo "something is mounted in ~/$2, or what is mounted there could not be read: unmount it, then run it again" >&2; exit 1; }; }`,
];

// invariant: the mark of an older Spwn names a commit and no sum, so the folder is compared with that very commit, fetched
// again: the same goes, as it always did; one that changed, or whose commit cannot be had, stays, and the step ends well and
// says so. One that changed is then marked with the sum of what was placed. One is marked as one nothing can be told of, so
// the next plan says it stays with no step, only when git itself says that its commit or its repository is not there: a
// network, a sign-in or a time limit may answer the next time, so the mark stays as it was and the update is offered again.
// invariant: the words of a mark are a person's to change, so only a public address, a folder of a repository and a full
// commit are ever handed to git.
const untold = [
    `known() {`,
    '    case $1 in "$url" | https://github.com/*.git) ;; *) return 1 ;; esac',
    `    case /$2/ in // | //* | /-* | */../*) return 1 ;; esac`,
    `    case $3 in *[!0-9a-f]*) return 1 ;; esac`,
    `    [ "\${#3}" -ge 40 ]`,
    '}',
    'remarks() {',
    `    if [ -L "$dest" ] || [ -L "$dest/${skillMark}" ]; then return; fi`,
    `    printf '%s %s %s %s %s %s\\n' "$u" "$f" "$c" "\${o:-$plugin}" "\${s:--}" "$1" > "$tmp/mark"`,
    `    mv -f "$tmp/mark" "$dest/${skillMark}" 2> /dev/null || :`,
    '}',
    'gone() { grep -q -e "not our ref $c" -e "^fatal: repository .* not found" "$tmp/said"; }',
    'older() {',
    '    u= f= c= o= s= made=',
    '    : > "$tmp/said"',
    `    read -r u f c o s _r < "$dest/${skillMark}" || :`,
    '    if [ "$u $f $c" = "$url $path $commit" ]; then made=$held',
    '    elif known "$u" "$f" "$c" && fetched "$u" "$c" 2> "$tmp/said" && extracted was "$f" && [ -d "$tmp/was/$f" ]; then made=$(digest "$tmp/was/$f") || made=; fi',
    '    if [ -z "$made" ]; then',
    `        why="could not be fetched, so Spwn cannot tell whether you changed it: update again to retry, or delete that folder first to get the new one"`,
    `        if gone; then remarks ${untellable}; why="no longer exists, so Spwn cannot tell whether you changed it: to get the new one, delete that folder, then update again"; fi`,
    '        echo "~/$at stays: the version Spwn placed there $why"; exit 0',
    '    fi',
    '    if kept "$dest" "$made"; then return; fi',
    '    remarks "$made"',
    '    echo "~/$at stays: it changed after Spwn placed it"; exit 0',
    '}',
];

// invariant: a skill is the folder of one commit, fetched by its full id and checked to be that commit, so its files
// are the very bytes the id names; it holds a `SKILL.md` whose `name:` is the skill's. It lands whole by a rename in its
// parent folder, over a folder only when that one holds Spwn's mark, so a skill of the owner's is never written over; nor
// is one that changed since Spwn placed it, by the sum its mark holds or, with none, by the commit it names.
export const placing = [
    ownPath,
    'set -eu',
    ...unmounted,
    ...keeping,
    ...ownGit,
    '[ -n "$git" ] || { echo "this machine has no Git that Spwn can use. On a Mac, xcode-select --install brings one" >&2; exit 1; }',
    'url=$1 commit=$2 path=$3 name=$4 at=$5 dest="$HOME/$5" plugin=$6 sum=$7',
    'parent=$(dirname "$dest")',
    'mkdir -p "$parent"',
    ...fetchingSkill,
    ...untold,
    ...fetchingFolder,
    'unset GIT_DIR GIT_WORK_TREE GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS',
    'export GIT_CEILING_DIRECTORIES="$parent" GIT_TERMINAL_PROMPT=0',
    ...signingIn,
    'export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$tmp/gitconfig"',
    '"$git" init -q --template= "$tmp/repo"',
    'fetched "$url" "$commit" || exit 1',
    'extracted new "$path"',
    'test -f "$tmp/new/$path/SKILL.md"',
    `grep -Eq "^name:[[:space:]]*[\\"']?$name[\\"']?[[:space:]]*$" "$tmp/new/$path/SKILL.md"`,
    'held=$(digest "$tmp/new/$path")',
    `printf '%s %s %s %s %s %s\\n' "$url" "$path" "$commit" "$plugin" "$sum" "$held" > "$tmp/new/$path/${skillMark}"`,
    'if [ -e "$dest" ]; then',
    `    test -f "$dest/${skillMark}"`,
    '    free "$dest" "$at"',
    '    was=$(placedAs "$dest")',
    `    if [ -z "$was" ] || [ "$was" = ${untellable} ]; then older; elif ! kept "$dest" "$was"; then echo "~/$at stays: it changed after Spwn placed it" >&2; exit 1; fi`,
    '    free "$dest" "$at"',
    '    removed "$dest"',
    'fi',
    'mv "$tmp/new/$path" "$dest"',
].join('\n');

// invariant: a skill is taken back only where its folder holds Spwn's mark and that mark, read when the step runs,
// names the plugin it is taken back for: a skill another plugin placed there since the plan was read stays. So does one
// that is no longer what the mark says was placed, and the step ends well.
export const unplacing = [
    ownPath,
    ...unmounted,
    ...keeping,
    'd="$HOME/$1" p=$2 o=',
    `if [ -f "$d/${skillMark}" ]; then read -r _u _f _c o _s < "$d/${skillMark}" || :; fi`,
    'if [ -n "$p" ] && [ "$o" = "$p" ]; then',
    '    free "$d" "$1"',
    '    kept "$d" "$(placedAs "$d")" || { echo "~/$1 stays: it is no longer as Spwn placed it"; exit 0; }',
    '    removed "$d"',
    'fi',
].join('\n');
