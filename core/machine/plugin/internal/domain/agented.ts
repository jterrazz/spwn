import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Skill, Source } from '../../../../plugin/manifest.ts';
import { ledgerOf, markersOf } from './agents.ts';
import type { Agent } from './agents.ts';

// value: the file a skill Spwn placed holds beside its `SKILL.md`: the repository, the folder and the commit it was
// taken at. A folder without it is the owner's, never written over nor taken back.
export const skillMark = '.spwn-skill';

// value: what the mark of a skill says, the very line the step writes.
export function markOf(from: Source): string {
    return `https://github.com/${from.repo}.git ${from.path} ${from.commit}`;
}

// value: the folder of the home an agent reads the skill from.
export function placeOf(agent: Agent, skill: Skill): string {
    return `${agent.skills}/${skill.name}`;
}

const sh = '/bin/sh';

// invariant: a skill is the folder of one commit, fetched by its full id and checked to be that commit, so its files
// are the very bytes the id names; it holds a `SKILL.md` whose `name:` is the skill's. It lands whole by a rename in its
// parent folder, over a folder only when that one holds Spwn's mark, so a skill of the owner's is never written over.
const placing = [
    'set -eu',
    'url=$1 commit=$2 path=$3 name=$4 dest="$HOME/$5"',
    'parent=$(dirname "$dest")',
    'mkdir -p "$parent"',
    'tmp=$(mktemp -d "$parent/.spwn-skill.XXXXXX")',
    'trap \'rm -rf "$tmp"\' EXIT',
    'git init -q "$tmp/repo"',
    'git -C "$tmp/repo" fetch -q --depth 1 "$url" "$commit"',
    'test "$(git -C "$tmp/repo" rev-parse FETCH_HEAD)" = "$commit"',
    'git -C "$tmp/repo" archive --format=tar FETCH_HEAD -- "$path" | tar -x -C "$tmp"',
    'test -f "$tmp/$path/SKILL.md"',
    `grep -Eq "^name:[[:space:]]*[\\"']?$name[\\"']?[[:space:]]*$" "$tmp/$path/SKILL.md"`,
    `printf '%s %s %s\\n' "$url" "$path" "$commit" > "$tmp/$path/${skillMark}"`,
    `if [ -e "$dest" ]; then test -f "$dest/${skillMark}"; rm -rf "$dest"; fi`,
    'mv "$tmp/$path" "$dest"',
].join('\n');

// invariant: a skill is taken back only where its folder holds Spwn's mark.
const unplacing = `d="$HOME/$1"; if [ -f "$d/${skillMark}" ]; then rm -rf "$d"; fi`;

export function placesSkill(plugin: string, agent: Agent, skill: Skill, from: Source): Step {
    const place = placeOf(agent, skill);
    return writes(
        `${plugin}: place the skill ${skill.name} for ${agent.command} in ~/${place}, from ${from.repo} ${from.path} at ${from.commit}`,
        [
            sh,
            '-c',
            placing,
            'sh',
            `https://github.com/${from.repo}.git`,
            from.commit,
            from.path,
            skill.name,
            place,
        ],
        `~/${place}`,
    );
}

export function unplacesSkill(plugin: string, agent: Agent, skill: Skill): Step {
    const place = placeOf(agent, skill);
    return writes(
        `${plugin}: take back the skill ${skill.name} of ${agent.command} from ~/${place}, where Spwn placed it`,
        [sh, '-c', unplacing, 'sh', place],
        `~/${place}`,
    );
}

// invariant: an entry is written by its key alone, every other key of the file kept as jq reads it, only over an entry
// that is the one Spwn wrote before or the one it writes now: an entry of the owner's under that name refuses the step.
// The ledger is written first, so a step cut short leaves an entry Spwn knows, never one it would take for his.
const entering = [
    'set -eu',
    'f="$HOME/$1" l="$HOME/$2" k=$3 n=$4 v=$5 old=$6',
    'mkdir -p "$(dirname "$f")" "$(dirname "$l")"',
    `[ -s "$f" ] || printf '{}\\n' > "$f"`,
    `[ -s "$l" ] || printf '{}\\n' > "$l"`,
    't=$(mktemp "$l.XXXXXX")',
    `jq --arg n "$n" --argjson v "$v" '.[$n] = $v' "$l" > "$t"`,
    'mv "$t" "$l"',
    't=$(mktemp "$f.XXXXXX")',
    `jq --arg k "$k" --arg n "$n" --argjson v "$v" --argjson old "$old" 'if ((.[$k] // {})[$n] // null) == $old or ((.[$k] // {})[$n] // null) == $v then .[$k][$n] = $v else error("the entry \\($n) is not spwn\\u0027s") end' "$f" > "$t"`,
    'mv "$t" "$f"',
].join('\n');

// invariant: an entry is taken back only while it is the one the ledger says Spwn wrote; then the ledger forgets it.
const unentering = [
    'set -eu',
    'f="$HOME/$1" l="$HOME/$2" k=$3 n=$4 v=$5',
    'if [ -s "$f" ]; then',
    't=$(mktemp "$f.XXXXXX")',
    `jq --arg k "$k" --arg n "$n" --argjson v "$v" 'if ((.[$k] // {})[$n] // null) == $v then del(.[$k][$n]) else . end' "$f" > "$t"`,
    'mv "$t" "$f"',
    'fi',
    'if [ -s "$l" ]; then',
    't=$(mktemp "$l.XXXXXX")',
    `jq --arg n "$n" 'del(.[$n])' "$l" > "$t"`,
    'mv "$t" "$l"',
    'fi',
].join('\n');

export function entersServer(
    plugin: string,
    agent: Agent,
    name: string,
    entry: { readonly now: unknown; readonly before: unknown },
): Step {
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
            JSON.stringify(entry.now),
            JSON.stringify(entry.before ?? null),
        ],
        `~/${agent.config}`,
        `~/${ledgerOf(agent)}`,
    );
}

export function unentersServer(plugin: string, agent: Agent, name: string, written: unknown): Step {
    return writes(
        `${plugin}: take back the MCP server ${name} from ~/${agent.config} of ${agent.command}, as Spwn wrote it`,
        [
            sh,
            '-c',
            unentering,
            'sh',
            agent.config,
            ledgerOf(agent),
            agent.key,
            name,
            JSON.stringify(written),
        ],
        `~/${agent.config}`,
        `~/${ledgerOf(agent)}`,
    );
}

// invariant: a TOML configuration changes only between the markers of the server's block: the block is cut out
// whole, then written again at the end of the file when it has lines, after a line end given to a last line that had
// none; every other byte stays as it was.
const blocking = [
    'set -eu',
    'f="$HOME/$1" b=$2 e=$3 body=$4',
    'mkdir -p "$(dirname "$f")"',
    'touch "$f"',
    't=$(mktemp "$f.XXXXXX")',
    `awk -v b="$b" -v e="$e" '$0==b{skip=1;next} $0==e{skip=0;next} !skip' "$f" > "$t"`,
    'if [ -n "$body" ]; then',
    'if [ -s "$t" ] && [ -n "$(tail -c 1 "$t")" ]; then echo >> "$t"; fi',
    `printf '%s\\n%s\\n%s\\n' "$b" "$body" "$e" >> "$t"`,
    'fi',
    'mv "$t" "$f"',
].join('\n');

export function blocksServer(plugin: string, agent: Agent, name: string, body: string): Step {
    const [start, end] = markersOf(name);
    const does =
        body === ''
            ? `${plugin}: take back the block of the MCP server ${name} from ~/${agent.config} of ${agent.command}`
            : `${plugin}: write the MCP server ${name} into ~/${agent.config} for ${agent.command}, between Spwn's markers`;
    return writes(
        does,
        [sh, '-c', blocking, 'sh', agent.config, start, end, body],
        `~/${agent.config}`,
    );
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
