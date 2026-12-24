import { mounts } from '../../../../kernel/step/mounts.ts';
import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { skillFolders } from './agents.ts';
import { finders, skillMark } from './kept.ts';
import { ownPath } from './pathed.ts';

// value: the copy of a skill an older Spwn placed for one agent, the place its new copy stands or will stand at, and the
// plugin both are of.
export type Older = {
    readonly command: string;
    readonly name: string;
    readonly place: string;
    readonly plugin: string;
    readonly shared: string;
};

// value: what the older copy is beside the new one: the `same` place reached twice, one a path of the home leads to
// (`linked`), one a path Spwn cannot read may lead to (`doubted`), the `twin` of the new copy, one whose new copy is not
// there yet (`early`), or one Spwn cannot tell is as it placed it; `by` is that path, from the home, empty for the others.
export type Standing = {
    readonly is: 'doubted' | 'early' | 'linked' | 'same' | 'twin' | 'unsure';
    readonly by: string;
};

const standings = ['doubted', 'early', 'linked', 'same', 'twin', 'unsure'] as const;

export const unsure: Standing = { by: '', is: 'unsure' };

const sh = '/bin/sh';

// invariant: two paths are one place by what the disk says (`-ef`), never by their letters: `inside` asks it of the first
// one's real folder and of each folder above it, and ends with 2 when that folder cannot be read.
const inside = [
    'inside() {',
    '    w=$(cd -P -- "$1" && pwd -P) || return 2',
    '    while :; do',
    '        if [ "$w" -ef "$2" ]; then return 0; fi',
    '        if [ -z "$w" ] || [ "$w" = / ]; then return 1; fi',
    `        w=\${w%/*}; w=\${w:-/}`,
    '    done',
    '}',
];

// value: `keep` ends the look with a path that leads to the older copy, or may; `ends` looks at where one path really
// ends: at the older copy, in it, or at a folder that holds it. A link is followed step by step,
// for `readlink -f` of a Mac says nothing of one whose end is gone: a dead link is judged by the nearest folder that is
// there on its way, and one that turns in a circle is a doubt.
const ends = [
    `keep() { echo "$1 \${2#"$HOME"/}"; exit; }`,
    'ends() {',
    '    if inside "$old" "$1"; then keep linked "$1"; fi',
    '    if [ ! -L "$1" ]; then return; fi',
    '    t=$1 n=0',
    '    while [ ! -d "$t" ]; do',
    '        if [ -L "$t" ]; then',
    '            n=$((n + 1)); to=$(readlink "$t") || keep doubted "$1"',
    '            if [ -z "$to" ] || [ "$n" -gt 40 ]; then keep doubted "$1"; fi',
    `            case $to in /*) t=$to ;; *) t=\${t%/*}/$to ;; esac`,
    '        else',
    `            t=\${t%/*}; t=\${t:-/}`,
    '        fi',
    '    done',
    '    got=0; inside "$t" "$old" || got=$?',
    '    case $got in 0) keep linked "$1" ;; 2) keep doubted "$1" ;; esac',
    '}',
];

// invariant: the look is bounded: each folder of skills Spwn knows, each entry of it, and each link in an entry that is a
// folder, by where it really ends. A folder that cannot be listed is a doubt, never a folder with nothing in it. The
// older copy itself is passed by its own path alone, so another path that ends there is seen.
const looking = [
    'listed() { [ -r "$1" ] && [ -x "$1" ] || keep doubted "$1"; }',
    'entries() {',
    `    if [ "$1" != "\${old%/*}" ] && { [ -e "$1" ] || [ -L "$1" ]; }; then ends "$1"; fi`,
    '    if [ ! -d "$1" ]; then return; fi',
    '    listed "$1"',
    '    for one in "$1"/* "$1"/.[!.]* "$1"/..?*; do',
    '        if [ "$one" = "$old" ] || { [ ! -e "$one" ] && [ ! -L "$one" ]; }; then continue; fi',
    '        ends "$one"',
    '        if [ ! -d "$one" ]; then continue; fi',
    '        listed "$one"',
    '        for two in "$one"/* "$one"/.[!.]* "$one"/..?*; do',
    '            if [ -L "$two" ]; then ends "$two"; fi',
    '        done',
    '    done',
    '}',
    'look() (',
    '    for folder; do',
    `        for up in "$HOME/\${folder%%/*}" "$HOME"/\${folder%/*}; do if [ -d "$up" ]; then listed "$up"; fi; done`,
    '        for at in "$HOME"/$folder; do entries "$at"; done',
    '    done',
    ')',
];

// value: run over all a copy holds, fails at the first the other copy does not hold alike: a folder, a link to the same
// words, or a file of the same bytes that runs or does not; a plain file of the Finder's counts for neither.
const holding = [
    'o=$1; shift',
    'runs() { if [ -x "$1" ]; then echo x; fi; }',
    'for f; do',
    `    if [ "$f" = './${skillMark}' ]; then [ ! -L "$f" ]`,
    `    elif [ "\${f##*/}" = ${finders} ] && [ ! -L "$f" ] && [ -f "$f" ]; then :`,
    '    elif [ -L "$f" ]; then [ -L "$o/$f" ] && [ "$(readlink "$f")" = "$(readlink "$o/$f")" ]',
    '    elif [ -L "$o/$f" ]; then false',
    '    elif [ -d "$f" ]; then [ -d "$o/$f" ]',
    '    elif [ -f "$f" ]; then [ -f "$o/$f" ] && [ "$(runs "$f")" = "$(runs "$o/$f")" ] && cmp -s "$f" "$o/$f"',
    '    else false; fi || exit 1',
    'done',
].join('\n');

// invariant: an older copy is Spwn's to take back only when the new copy stands, of the same plugin, repository, folder
// and commit, and the two hold the very same files: the mark says who placed a folder, never that nobody changed it. The
// real places come first, for a link may make the older copy the new one, or one another agent reads.
const telling = [
    'set -u',
    ...inside,
    ...ends,
    ...looking,
    `holding='${holding.replaceAll("'", String.raw`'\''`)}'`,
    'holds() ( cd -P -- "$1" && find . -exec /bin/sh -c "$holding" sh "$2" {} + )',
    `marked() { u= f= c= p=; if [ -f "$1/${skillMark}" ]; then read -r u f c p _s < "$1/${skillMark}" || :; fi; }`,
    'tell() {',
    '    if [ "$old" -ef "$new" ]; then echo same; return; fi',
    '    kept=$(look "$@") || kept=doubted',
    '    if [ -n "$kept" ]; then echo "$kept"; return; fi',
    '    marked "$old"',
    '    if [ -L "$old" ] || [ ! -d "$old" ] || [ -z "$p" ] || [ "$p" != "$plugin" ]; then echo unsure; return; fi',
    '    if [ ! -e "$new" ] && [ ! -L "$new" ]; then echo early; return; fi',
    '    was="$u $f $c $p"',
    '    marked "$new"',
    '    if [ "$u $f $c $p" = "$was" ] && [ -f "$new/SKILL.md" ] && holds "$old" "$new" && holds "$new" "$old"; then echo twin; else echo unsure; fi',
    '}',
    'old="$HOME/$1" new="$HOME/$2" plugin=$3 place=$1',
    'shift 3',
].join('\n');

// value: the line that opens the read of an older copy, which writes nothing.
export const asking = ': spwn-older';

// value: the line that opens the step that takes an older copy back.
export const taking = ': spwn-older-back';

const reading = [asking, ownPath, telling, 'tell "$@" 2> /dev/null'].join('\n');

// invariant: what the plan read is told again when the step runs, just before anything is removed: a copy that is no
// longer the twin of a new one that stands is left there, and the step ends well.
const takingBack = [
    taking,
    ownPath,
    telling,
    mounts,
    'is=$(tell "$@" 2> /dev/null) || is=unsure',
    'case $is in',
    '    twin) ;;',
    `    linked*) echo "~/$place stays: ~/\${is#* } leads to it"; exit 0 ;;`,
    `    doubted*) echo "~/$place stays: Spwn cannot read ~/\${is#* }, which may lead to it"; exit 0 ;;`,
    '    early | same) echo "~/$place stays: no other copy of it stands"; exit 0 ;;',
    '    *) echo "~/$place stays: it is not just what Spwn placed there, or Spwn cannot tell"; exit 0 ;;',
    'esac',
    'mounted "$old" || { echo "something is mounted in ~/$place, or what is mounted there could not be read: unmount it, then run it again" >&2; exit 1; }',
    'removed "$old"',
].join('\n');

// value: the words such a script is given, ended by every folder of skills Spwn knows.
function words({ place, plugin, shared }: Older): readonly string[] {
    return ['sh', place, shared, plugin, ...skillFolders];
}

// value: the read that tells how an older copy stands.
export function asksOlder(older: Older): readonly string[] {
    return [sh, '-c', reading, ...words(older)];
}

// value: the answer of that read, a path in it with no character that writes over a line; anything else is no way to tell.
export function standingRead(output: string): Standing {
    const [line = ''] = output.split('\n');
    const [word = ''] = line.split(' ');
    const is = standings.find((one) => one === word);
    const by = line.slice(word.length + 1).replaceAll(/[\p{Cc}\p{Cf}]/gu, '?');
    return is === undefined ? unsure : { by, is };
}

export function takesOlder(older: Older): Step {
    const { command, name, place, plugin } = older;
    return writes(
        `${plugin}: take back the skill ${name} of ${command} from ~/${place}, where Spwn placed it, unless a file there changed; a link of yours to it from elsewhere will lead nowhere`,
        [sh, '-c', takingBack, ...words(older)],
        `~/${place}`,
    );
}
