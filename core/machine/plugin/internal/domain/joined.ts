import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import type { Added } from './merging.ts';
import { prelude } from './placed.ts';

const sh = '/bin/sh';

// invariant: a merge writes the owner's JSON file only where the plan saw it: absent, or holding the very bytes the plan
// read (`was`, their sha256), never through a link, never over a folder. jq takes out the entries Spwn added before
// that its file no longer gives (`gone`), each only while it is still as Spwn added it, then adds the entries the plan
// counted (`added`), each at the place the plan read empty or at the end of his array; every other key and entry is his
// and kept in its order. The new text lands by a rename beside his file, which keeps its mode, then the mark says
// exactly the entries Spwn added, so a taking back removes those and no more; a mark of no line is forgotten. A plan
// that adds and takes out nothing leaves the file's bytes as they are and writes the mark alone.
const merging = [
    'act=file-merge',
    ...prelude,
    'f="$HOME/$1" m="$HOME/$2" was=$3 gone=$4 added=$5 mark=$6',
    'into "$1"; into "$2"',
    '[ ! -L "$f" ] || fail "~/$1 is a link: nothing is written through it"',
    'if [ -z "$was" ]; then',
    '  [ ! -e "$f" ] || fail "~/$1 is there, and was not when the plan was read"',
    'else',
    '  { [ -f "$f" ] && [ "$(sum < "$f")" = "$was" ]; } || fail "~/$1 is no longer the file the plan read"',
    'fi',
    'if [ "$gone$added" != "[][]" ]; then',
    '  command -v jq >/dev/null 2>&1 || fail "the machine has no jq, which merges into ~/$1"',
    '  t=$(mktemp "$f.XXXXXX")',
    `  trap 'rm -f "$t"' EXIT`,
    '  if [ -e "$f" ]; then cp -p "$f" "$t"; fi',
    `  { if [ -s "$f" ]; then cat "$f"; else printf '{}'; fi; } | jq --argjson gone "$gone" --argjson added "$added" 'def drop($x): (map(. == $x) | index(true)) as $i | if $i == null then . else del(.[$i]) end; reduce ($gone | reverse)[] as $o (.; if ($o | has("item")) then (if (getpath($o.path) | type) == "array" then setpath($o.path; getpath($o.path) | drop($o.item)) else . end) elif getpath($o.path) == $o.value then delpaths([$o.path]) else . end) | reduce $added[] as $o (.; if ($o | has("item")) then setpath($o.path; (getpath($o.path) // []) + [$o.item]) else setpath($o.path; $o.value) end)' > "$t"`,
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
// out, which are the plugin's and Spwn's, never a byte of his; it holds his file to the sha256 the plan read.
export function mergesFile(
    owner: { readonly plugin: string; readonly sum: string },
    given: {
        readonly rel: string;
        readonly mark: string;
        readonly was: string;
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
        [
            sh,
            '-c',
            merging,
            'sh',
            given.rel,
            given.mark,
            given.was,
            JSON.stringify(given.gone),
            JSON.stringify(given.added),
            given.record,
        ],
        `~/${given.rel}`,
        `~/${given.mark}`,
    );
}

// value: the step that takes back the entries a merge added to the owner's file, as far as each is still as Spwn added
// it, then forgets the mark; a file that is no longer an object Spwn can read is left, and the mark forgotten.
export function unmergesFile(
    plugin: string,
    given: {
        readonly rel: string;
        readonly mark: string;
        readonly was: string;
        readonly gone: readonly Added[];
    },
): Step {
    const lines = given.gone.map((one) => drawn('-', one));
    return writes(
        [
            `${plugin}: take back what it merged into ~/${given.rel}, as far as it is as Spwn added it${lines.length === 0 ? '' : ':'}`,
            ...lines,
        ].join('\n'),
        [
            sh,
            '-c',
            merging,
            'sh',
            given.rel,
            given.mark,
            given.was,
            JSON.stringify(given.gone),
            '[]',
            '',
        ],
        `~/${given.rel}`,
        `~/${given.mark}`,
    );
}
