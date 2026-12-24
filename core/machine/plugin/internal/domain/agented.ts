import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Skill, Source } from '../../../../plugin/manifest.ts';
import { ledgerOf, markersOf } from './agents.ts';
import type { Agent } from './agents.ts';
import { heard, whole } from './handed.ts';
import { placing, unplacing } from './landing.ts';
import { ownPath } from './pathed.ts';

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

// value: a mark read: what it holds, empty where it no longer names a repository, a folder and a commit, as a mark a person
// emptied, and the plugin and sum it was placed from, none for a mark that names none.
export function markRead(text: string): { readonly holds: string; readonly owner?: Owner } {
    const [url = '', path = '', commit = '', plugin, sum] = text.trim().split(/\s+/u);
    const holds = commit === '' ? '' : `${url} ${path} ${commit}`;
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

// value: a step that writes again, otherwise, what Spwn placed before, its words saying so, and that it looks first where
// only the step can tell whether a person changed it (`told` is false).
export function replacing(step: Step, told = true): Step {
    const looks = told ? '' : ', kept if you changed it';
    return step.saying(`${step.does()}, over the one Spwn placed before${looks}`);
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
