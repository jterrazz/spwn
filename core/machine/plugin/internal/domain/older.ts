import { mounts } from '../../../../kernel/step/mounts.ts';
import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { skillMark } from './agented.ts';
import { agents } from './agents.ts';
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

// value: what the older copy is beside the new one: the `same` place reached twice, one another agent reaches (`linked`),
// the `twin` of the new copy, one whose new copy is not there yet (`early`), or one Spwn cannot tell is as it placed it.
export type Standing = 'early' | 'linked' | 'same' | 'twin' | 'unsure';

const standings: readonly Standing[] = ['early', 'linked', 'same', 'twin', 'unsure'];

const sh = '/bin/sh';

// invariant: two paths are one place by what the disk says (`-ef`), never by their letters: `inside` asks it of the first
// one's real folder and of each folder above it.
const inside = [
    'inside() {',
    '    w=$(cd -P -- "$1" && pwd -P) || return 1',
    '    while :; do',
    '        if [ "$w" -ef "$2" ]; then return 0; fi',
    '        if [ -z "$w" ] || [ "$w" = / ]; then return 1; fi',
    `        w=\${w%/*}; w=\${w:-/}`,
    '    done',
    '}',
].join('\n');

// value: run over the links of an agent's folder of skills, fails at the first that reaches the older copy.
const reaching = [
    inside,
    'old=$1; shift',
    'for l; do',
    '    if [ ! -e "$l" ]; then continue; fi',
    '    if [ -d "$l" ]; then',
    '        if inside "$l" "$old" || inside "$old" "$l"; then exit 1; fi',
    '    else',
    '        t=$(readlink -f "$l") || exit 1',
    '        if inside "$(dirname "$t")" "$old"; then exit 1; fi',
    '    fi',
    'done',
].join('\n');

// value: run over all a copy holds, fails at the first the other copy does not hold alike: a folder, a link to the same
// words, or a file of the same bytes that runs or does not.
const holding = [
    'o=$1; shift',
    'runs() { if [ -x "$1" ]; then echo x; fi; }',
    'for f; do',
    `    if [ "$f" = './${skillMark}' ]; then [ ! -L "$f" ]`,
    '    elif [ -L "$f" ]; then [ -L "$o/$f" ] && [ "$(readlink "$f")" = "$(readlink "$o/$f")" ]',
    '    elif [ -L "$o/$f" ]; then false',
    '    elif [ -d "$f" ]; then [ -d "$o/$f" ]',
    '    elif [ -f "$f" ]; then [ -f "$o/$f" ] && [ "$(runs "$f")" = "$(runs "$o/$f")" ] && cmp -s "$f" "$o/$f"',
    '    else false; fi || exit 1',
    'done',
].join('\n');

// invariant: an older copy is Spwn's to take back only when the new copy stands, of the same plugin, repository, folder
// and commit, and the two hold the very same files: the mark says who placed a folder, never that nobody changed it. The
// real places come first, for a link may make the older copy the new one, or the copy another agent reads.
const telling = [
    'set -u',
    inside,
    `reaching='${reaching.replaceAll("'", String.raw`'\''`)}'`,
    `holding='${holding.replaceAll("'", String.raw`'\''`)}'`,
    'holds() ( cd -P -- "$1" && find . -exec /bin/sh -c "$holding" sh "$2" {} + )',
    `marked() { u= f= c= p=; if [ -f "$1/${skillMark}" ]; then read -r u f c p _s < "$1/${skillMark}" || :; fi; }`,
    'reached() {',
    '    for folder; do',
    '        at="$HOME/$folder"',
    '        if [ ! -d "$at" ]; then continue; fi',
    '        if inside "$old" "$at" || inside "$at" "$old"; then return 0; fi',
    '        find "$at/." -type l -exec /bin/sh -c "$reaching" sh "$old" {} + || return 0',
    '    done',
    '    return 1',
    '}',
    'tell() {',
    '    if [ "$old" -ef "$new" ]; then echo same; return; fi',
    '    if reached "$@"; then echo linked; return; fi',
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
    'if [ "$(tell "$@" 2> /dev/null)" != twin ]; then exit 0; fi',
    'mounted "$old" || { echo "something is mounted in ~/$place, or what is mounted there could not be read: unmount it, then run it again" >&2; exit 1; }',
    'rm -rf "$old"',
].join('\n');

// value: the words a script about an older copy is given: the copy, the new one, the plugin, and every other folder an
// agent reads skills from, whether that agent is on the machine or not.
function words({ place, plugin, shared }: Older): readonly string[] {
    const folders = new Set(agents.flatMap((agent) => [agent.skills, ...agent.former]));
    folders.delete(place.slice(0, place.lastIndexOf('/')));
    return ['sh', place, shared, plugin, ...folders];
}

// value: the read that tells how an older copy stands.
export function asksOlder(older: Older): readonly string[] {
    return [sh, '-c', reading, ...words(older)];
}

// value: the answer of that read; anything else is no way to tell.
export function standingRead(output: string): Standing {
    return standings.find((one) => one === output.trim()) ?? 'unsure';
}

export function takesOlder(older: Older): Step {
    const { command, name, place, plugin } = older;
    return writes(
        `${plugin}: take back the skill ${name} of ${command} from ~/${place}, where Spwn placed it, unless a file there changed`,
        [sh, '-c', takingBack, ...words(older)],
        `~/${place}`,
    );
}
