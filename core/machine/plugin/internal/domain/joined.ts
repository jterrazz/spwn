import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { heard, whole } from './handed.ts';
import type { Added } from './merging.ts';
import { prelude } from './placed.ts';

const sh = '/bin/sh';

// invariant: a merge holds the owner's JSON file to its own entries, never to his bytes, so several plugins of one plan
// merge into one file each in turn: when the step runs, jq finds every entry it takes out (`gone`) still as Spwn added
// it, takes them out, then finds every place it adds to (`added`) still as the plan read it, a key absent or an array
// that lacks the entry, and adds each there, at the end of his array; any other answer, or a file that is no JSON
// object, writes nothing. Every other key and entry is his and kept in its order. Never through a link, never over a
// folder. The new text lands by a rename beside his file, which keeps its mode, then the mark says exactly the entries
// Spwn added, so a taking back removes those and no more; a mark of no line is forgotten. A plan that adds and takes
// out nothing leaves the file's bytes as they are and writes the mark alone.
const merging = [
    'act=file-merge',
    ...prelude,
    'f="$HOME/$1" m="$HOME/$2"',
    heard,
    'IFS= read -r asked; heard; mark=$heard',
    'into "$1"; into "$2"',
    '[ ! -L "$f" ] || fail "~/$1 is a link: nothing is written through it"',
    '[ ! -e "$f" ] || [ -f "$f" ] || fail "~/$1 is no file: nothing is merged into it"',
    'if [ "$asked" != "[[],[]]" ]; then',
    '  command -v jq >/dev/null 2>&1 || fail "the machine has no jq, which merges into ~/$1"',
    '  t=$(mktemp "$f.XXXXXX")',
    `  trap 'rm -f "$t"' EXIT`,
    '  if [ -e "$f" ]; then cp -p "$f" "$t"; fi',
    `  { printf '%s\\n' "$asked"; if [ -s "$f" ]; then cat "$f"; else printf '{}'; fi; } | jq -s 'def at($d; $p): try ($d | getpath($p)) catch null; def holds($d; $o): at($d; $o.path) as $v | if ($o | has("item")) then ($v | type) == "array" and ($v | any(. == $o.item)) else $v == $o.value end; def lacks($d; $o): at($d; $o.path) as $v | if ($o | has("item")) then $v == null or (($v | type) == "array" and ($v | any(. == $o.item) | not)) else $v == null end; def drop($x): (map(. == $x) | index(true)) as $i | if $i == null then . else del(.[$i]) end; if length != 2 then error("held") else . end | .[0][0] as $gone | .[0][1] as $added | .[1] | if type != "object" then error("held") else . end | . as $d | if all($gone[]; holds($d; .)) then . else error("held") end | reduce ($gone | reverse)[] as $o (.; if ($o | has("item")) then setpath($o.path; getpath($o.path) | drop($o.item)) else delpaths([$o.path]) end) | . as $d | if all($added[]; lacks($d; .)) then . else error("held") end | reduce $added[] as $o (.; if ($o | has("item")) then setpath($o.path; (getpath($o.path) // []) + [$o.item]) else setpath($o.path; $o.value) end)' > "$t" 2>/dev/null || fail "~/$1 no longer holds what the plan read: nothing is merged into it"`,
    '  mv -f "$t" "$f"',
    'fi',
    `if [ -n "$mark" ]; then printf '%s\n' "$mark" > "$m"; else rm -f "$m"; fi`,
].join('\n');

// value: one entry of a merge as the plan draws it: its path of keys, `[]` for an entry of an array, and its value.
function drawn(sign: '+' | '-', added: Added): string {
    const path = added.path.join('.');
    return 'item' in added
        ? `${sign} ${path}[] ${JSON.stringify(added.item)}`
        : `${sign} ${path} ${JSON.stringify(added.value)}`;
}

// value: the step that merges a plugin's JSON file into the owner's: its words show every entry it adds and takes
// out, which are the plugin's and Spwn's, never a byte of his; it holds his file to those entries alone.
export function mergesFile(
    owner: { readonly plugin: string; readonly sum: string },
    given: {
        readonly rel: string;
        readonly mark: string;
        readonly gone: readonly Added[];
        readonly added: readonly Added[];
        readonly record: string;
    },
): Step {
    const lines = [
        ...given.gone.map((one) => drawn('-', one)),
        ...given.added.map((one) => drawn('+', one)),
    ];
    const head =
        lines.length === 0
            ? `${owner.plugin}: say in its mark what it merged into ~/${given.rel}, whose entries stay as they are`
            : `${owner.plugin}: merge into ~/${given.rel}, every key and entry of the owner's kept:`;
    return writes(
        [head, ...lines].join('\n'),
        [sh, '-c', merging, 'sh', given.rel, given.mark],
        `~/${given.rel}`,
        `~/${given.mark}`,
    ).given(whole([JSON.stringify([given.gone, given.added])], given.record));
}

// value: the step that takes back the entries a merge added to the owner's file, as far as each is still as Spwn added
// it, then forgets the mark; a file that is no longer an object Spwn can read is left, and the mark forgotten.
export function unmergesFile(
    plugin: string,
    given: {
        readonly rel: string;
        readonly mark: string;
        readonly gone: readonly Added[];
    },
): Step {
    const lines = given.gone.map((one) => drawn('-', one));
    return writes(
        [
            `${plugin}: take back what it merged into ~/${given.rel}, as far as it is as Spwn added it${lines.length === 0 ? '' : ':'}`,
            ...lines,
        ].join('\n'),
        [sh, '-c', merging, 'sh', given.rel, given.mark],
        `~/${given.rel}`,
        `~/${given.mark}`,
    ).given(whole([JSON.stringify([given.gone, []])], ''));
}
