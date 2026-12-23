import { mounts } from '../../../../kernel/step/mounts.ts';
import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Skill, Source } from '../../../../plugin/manifest.ts';
import { ledgerOf, markersOf } from './agents.ts';
import type { Agent } from './agents.ts';
import { fetchingSkill, signingIn } from './cloned.ts';
import { heard, whole } from './handed.ts';
import { keeping, skillMark } from './kept.ts';
import { ownGit, ownPath } from './pathed.ts';

// value: the plugin an item Spwn placed came from, and the sum of that plugin's file it was placed from: what a skill's
// mark, a JSON entry's ledger and a TOML block keep on the machine, so a plugin of skills and servers alone, which keeps
// no record, is seen changed when its file is (DECISIONS of 2026-12-10, FLEET-CONSENT).
export type Owner = { readonly plugin: string; readonly sum: string };

export function sameOwner(one: Owner | undefined, other: Owner): boolean {
    return one?.plugin === other.plugin && one.sum === other.sum;
}

// value: what the mark of a skill says of what it holds: the repository, the folder and the commit.
export function markOf(from: Source): string {
    return `https://github.com/${from.repo}.git ${from.path} ${from.ref}`;
}

// value: the line the step writes in a skill's mark, but the sum of what it placed, which it takes when it runs.
export function markLine(from: Source, owner: Owner): string {
    return `${markOf(from)} ${owner.plugin} ${owner.sum}`;
}

// value: a mark read: what it holds, and the plugin and sum it was placed from, none for a mark that names none.
export function markRead(text: string): { readonly holds: string; readonly owner?: Owner } {
    const [url = '', path = '', commit = '', plugin, sum] = text.trim().split(/\s+/u);
    const holds = `${url} ${path} ${commit}`;
    return plugin === undefined || sum === undefined
        ? { holds }
        : { holds, owner: { plugin, sum } };
}

// value: the first line of a TOML block Spwn writes: the plugin and the sum it was written from.
export function ownerLine(owner: Owner): string {
    return `# spwn plugin ${owner.plugin} ${owner.sum}`;
}

// value: the plugin and sum a TOML block says it was written from, none for a block that says none.
export function blockOwner(block: string): Owner | undefined {
    const found = /^# spwn plugin (?<plugin>\S+) (?<sum>\S+)$/u.exec(block.split('\n')[0] ?? '');
    const plugin = found?.groups?.plugin;
    const sum = found?.groups?.sum;
    return plugin === undefined || sum === undefined ? undefined : { plugin, sum };
}

// value: the folder of the home an agent reads the skill from.
export function placeOf(agent: Agent, skill: Skill): string {
    return `${agent.skills}/${skill.name}`;
}

const sh = '/bin/sh';

// invariant: a folder of a skill goes only while nothing is mounted in it, for its removal would reach what is.
const unmounted = [
    mounts,
    `free() { mounted "$1" || { echo "something is mounted in ~/$2, or what is mounted there could not be read: unmount it, then run it again" >&2; exit 1; }; }`,
];

// invariant: a skill is the folder of one commit, fetched by its full id and checked to be that commit, so its files
// are the very bytes the id names; it holds a `SKILL.md` whose `name:` is the skill's. It lands whole by a rename in its
// parent folder, over a folder only when that one holds Spwn's mark, so a skill of the owner's is never written over; nor
// is one whose mark says what was placed and that changed since. A mark with no such record is written over.
const placing = [
    ownPath,
    'set -eu',
    ...unmounted,
    ...keeping,
    ...ownGit,
    '[ -n "$git" ] || { echo "this machine has no Git that Spwn can use. On a Mac, xcode-select --install brings one" >&2; exit 1; }',
    'url=$1 commit=$2 path=$3 name=$4 dest="$HOME/$5" plugin=$6 sum=$7',
    'parent=$(dirname "$dest")',
    'mkdir -p "$parent"',
    'tmp=$(mktemp -d "$parent/.spwn-skill.XXXXXX")',
    'trap \'rm -rf "$tmp"\' EXIT',
    'unset GIT_DIR GIT_WORK_TREE GIT_CONFIG_COUNT GIT_CONFIG_PARAMETERS',
    'export GIT_CEILING_DIRECTORIES="$parent" GIT_TERMINAL_PROMPT=0',
    ...signingIn,
    'export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$tmp/gitconfig"',
    '"$git" init -q --template= "$tmp/repo"',
    ...fetchingSkill,
    'test "$("$git" -C "$tmp/repo" rev-parse FETCH_HEAD)" = "$commit"',
    '"$git" -C "$tmp/repo" archive --format=tar FETCH_HEAD -- "$path" | tar -x -C "$tmp"',
    'test -f "$tmp/$path/SKILL.md"',
    `grep -Eq "^name:[[:space:]]*[\\"']?$name[\\"']?[[:space:]]*$" "$tmp/$path/SKILL.md"`,
    'held=$(digest "$tmp/$path")',
    `printf '%s %s %s %s %s %s\\n' "$url" "$path" "$commit" "$plugin" "$sum" "$held" > "$tmp/$path/${skillMark}"`,
    `if [ -e "$dest" ]; then test -f "$dest/${skillMark}"; free "$dest" "$5"; was=$(placedAs "$dest"); [ -z "$was" ] || kept "$dest" "$was" || { echo "~/$5 stays: it changed after Spwn placed it" >&2; exit 1; }; rm -rf "$dest"; fi`,
    'mv "$tmp/$path" "$dest"',
].join('\n');

// invariant: a skill is taken back only where its folder holds Spwn's mark and that mark, read when the step runs,
// names the plugin it is taken back for: a skill another plugin placed there since the plan was read stays. So does one
// that is no longer what the mark says was placed, and the step ends well.
const unplacing = [
    ownPath,
    ...unmounted,
    ...keeping,
    'd="$HOME/$1" p=$2 o=',
    `if [ -f "$d/${skillMark}" ]; then read -r _u _f _c o _s < "$d/${skillMark}" || :; fi`,
    'if [ -n "$p" ] && [ "$o" = "$p" ]; then',
    '    free "$d" "$1"',
    '    kept "$d" "$(placedAs "$d")" || { echo "~/$1 stays: it is no longer as Spwn placed it"; exit 0; }',
    '    rm -rf "$d"',
    'fi',
].join('\n');

export function placesSkill(owner: Owner, agent: Agent, skill: Skill, from: Source): Step {
    const place = placeOf(agent, skill);
    const { plugin } = owner;
    return writes(
        `${plugin}: place the skill ${skill.name} for ${agent.command} in ~/${place}, from ${from.repo} ${from.path} at ${from.ref}`,
        [
            sh,
            '-c',
            placing,
            'sh',
            `https://github.com/${from.repo}.git`,
            from.ref,
            from.path,
            skill.name,
            place,
            plugin,
            owner.sum,
        ],
        `~/${place}`,
    );
}

// value: the folder of a skill Spwn placed, by its place in the home, and the agent it was placed for, none when several
// read it.
export type Placed = { readonly command: string; readonly name: string; readonly place: string };

export function unplacesSkill(plugin: string, { command, name, place }: Placed): Step {
    const reader = command === '' ? '' : ` of ${command}`;
    return writes(
        `${plugin}: take back the skill ${name}${reader} from ~/${place}, where Spwn placed it`,
        [sh, '-c', unplacing, 'sh', place, plugin],
        `~/${place}`,
    );
}

// invariant: a file of the owner's is written where it really is: a link is followed to the file it names, and the new
// text lands there by a rename beside it, from a copy that keeps the file's mode, so a configuration his dotfiles link
// stays linked and a step cut short leaves the whole old text or the whole new one.
const inPlace = [
    `real() { if [ -L "$1" ]; then readlink -f "$1"; else printf '%s\\n' "$1"; fi; }`,
    heard,
    // value: jq run over what the step is handed, as `$v` and `$old`, then the file it is given, each a JSON text.
    `asking() { asked=$1; shift; { printf '%s\\n' "$heard"; cat; } | jq -s "$@" "if length == 2 then . else error(\\"no JSON object\\") end | .[0] as [\\$v, \\$old] | .[1] | $asked"; }`,
    'put() { p=$1; shift; t=$(mktemp "$p.XXXXXX"); cp -p "$p" "$t"; "$@" < "$p" > "$t" || { s=$?; rm -f "$t"; return $s; }; mv "$t" "$p"; }',
];

// invariant: an entry is written by its key alone, every other key of the file kept as jq reads it, only over no entry
// or one that is the one Spwn wrote before or the one it writes now: an entry of the owner's under that name refuses
// the step. No entry is nobody's, so a step planned over an entry another plugin's step took back first still writes.
// The ledger is written first, the entry with the plugin and sum it came from and the entry it replaces (`was`) until
// the file holds the new one, so a step cut short leaves an entry Spwn knows, never one it would take for his.
const entering = [
    ownPath,
    'set -eu',
    ...inPlace,
    'f="$HOME/$1" l="$HOME/$2" k=$3 n=$4 p=$5 s=$6',
    'heard',
    'f=$(real "$f") l=$(real "$l")',
    'mkdir -p "$(dirname "$f")" "$(dirname "$l")"',
    `[ -s "$f" ] || printf '{}\\n' > "$f"`,
    `[ -s "$l" ] || printf '{}\\n' > "$l"`,
    `put "$l" asking '.[$n] = {plugin: $p, sum: $s, entry: $v} + (if $old == null then {} else {was: $old} end)' --arg n "$n" --arg p "$p" --arg s "$s"`,
    `put "$f" asking '((.[$k] // {})[$n] // null) as $e | if $e == null or $e == $old or $e == $v then .[$k][$n] = $v else error("the entry \\($n) is not spwn\\u0027s") end' --arg k "$k" --arg n "$n"`,
    `put "$l" jq --arg n "$n" 'del(.[$n].was)'`,
].join('\n');

// invariant: an entry is taken back only while the ledger, read when the step runs, says the plugin it is taken back
// for wrote it, and only while it is the entry Spwn wrote; then the ledger forgets it. An entry another plugin wrote
// under that name since the plan was read stays, and so does its ledger entry.
const unentering = [
    ownPath,
    'set -eu',
    ...inPlace,
    'f="$HOME/$1" l="$HOME/$2" k=$3 n=$4 p=$5',
    'heard',
    'f=$(real "$f") l=$(real "$l")',
    '[ -s "$l" ] || exit 0',
    `[ "$(jq -r --arg n "$n" --arg p "$p" 'if ((.[$n] | objects | .plugin) // null) == $p then "mine" else "" end' "$l" 2>/dev/null || :)" = mine ] || exit 0`,
    `if [ -s "$f" ]; then put "$f" asking 'if ((.[$k] // {})[$n] // null) == $v then del(.[$k][$n]) else . end' --arg k "$k" --arg n "$n"; fi`,
    `if [ -s "$l" ]; then put "$l" jq --arg n "$n" 'del(.[$n])'; fi`,
].join('\n');

export function entersServer(
    owner: Owner,
    agent: Agent,
    name: string,
    entry: { readonly now: unknown; readonly before: unknown },
): Step {
    const { plugin } = owner;
    return writes(
        `${plugin}: write the MCP server ${name} into ~/${agent.config} for ${agent.command}, by its key alone`,
        [
            sh,
            '-c',
            entering,
            'sh',
            agent.config,
            ledgerOf(agent),
            agent.key,
            name,
            plugin,
            owner.sum,
        ],
        `~/${agent.config}`,
        `~/${ledgerOf(agent)}`,
    ).given(whole([], JSON.stringify([entry.now, entry.before ?? null])));
}

export function unentersServer(plugin: string, agent: Agent, name: string, written: unknown): Step {
    return writes(
        `${plugin}: take back the MCP server ${name} from ~/${agent.config} of ${agent.command}, as Spwn wrote it`,
        [sh, '-c', unentering, 'sh', agent.config, ledgerOf(agent), agent.key, name, plugin],
        `~/${agent.config}`,
        `~/${ledgerOf(agent)}`,
    ).given(whole([], JSON.stringify([written, null])));
}

// invariant: a TOML configuration changes only between the markers of the server's block: a block is cut out only
// whole, from its start marker to its end marker; a start marker with no end after it, and an end marker with no start
// before it, are kept with every line after them. The block is then written again at the end of the file when it has
// lines, every line of the file ending with a line end; every other byte stays as it was. A block taken back, with no
// lines to write, is cut only when its first line, read when the step runs, says the plugin it is taken back for: a
// block another plugin wrote there since the plan was read stays.
const blocking = [
    ownPath,
    'set -eu',
    ...inPlace,
    'f="$HOME/$1" b=$2 e=$3 p=$4',
    'heard; body=$heard',
    'f=$(real "$f")',
    'mkdir -p "$(dirname "$f")"',
    'touch "$f"',
    'if [ -n "$body" ]; then o=; else o="# spwn plugin $p "; fi',
    `whole() { awk -v b="$b" -v e="$e" -v o="$o" 'held && $0==e {held=0; if (!ours) printf "%s%s\\n", kept, $0; kept=""; next} held {if (first) {first=0; ours=(o=="" || index($0, o)==1)} kept=kept $0 "\\n"; next} $0==b {held=1; first=1; ours=(o==""); kept=$0 "\\n"; next} {print} END {if (held) printf "%s", kept}'; if [ -n "$body" ]; then printf '%s\\n%s\\n%s\\n' "$b" "$body" "$e"; fi; }`,
    'put "$f" whole',
].join('\n');

export function blocksServer(plugin: string, agent: Agent, name: string, body: string): Step {
    const [start, end] = markersOf(name);
    const does =
        body === ''
            ? `${plugin}: take back the block of the MCP server ${name} from ~/${agent.config} of ${agent.command}`
            : `${plugin}: write the MCP server ${name} into ~/${agent.config} for ${agent.command}, between Spwn's markers`;
    return writes(
        does,
        [sh, '-c', blocking, 'sh', agent.config, start, end, plugin],
        `~/${agent.config}`,
    ).given(whole([], body));
}

// value: one step given to an agent and, for one that writes again otherwise what Spwn placed before, what it writes
// now, which only the day's word consents to; a step whose input is the text of a file it places says so (`data`);
// a step that runs by day alone, as the restart of a process, says why (`daytime`).
export type Given = {
    readonly step: Step;
    readonly changed?: string;
    readonly data?: true;
    readonly daytime?: string;
};

// value: a step given to an agent that changes nothing Spwn placed.
export function plain(step: Step): Given {
    return { step };
}

// value: a step that writes again, otherwise, what Spwn placed before, its words saying so.
export function replacing(step: Step): Step {
    return step.saying(`${step.does()}, over the one Spwn placed before`);
}

// value: a line of the plan that runs nothing: what the plan leaves out, and why.
export function says(plugin: string, sentence: string): Step {
    return writes(`${plugin}: ${sentence}`, [sh, '-c', ':']);
}

// value: whether a step is a line of the plan that runs nothing.
export function isSaid(step: Step): boolean {
    const run = step.run();
    return run.length === 3 && run[0] === sh && run[1] === '-c' && run[2] === ':';
}
