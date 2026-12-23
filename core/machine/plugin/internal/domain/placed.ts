import { writes } from '../../../../kernel/step/step.ts';
import type { Step } from '../../../../kernel/step/step.ts';
import { markersOf, markLine, opens } from './filed.ts';
import type { Whole } from './filed.ts';
import { fed, heard, whole } from './handed.ts';
import { changeOf } from './lined.ts';
import { ownPath } from './pathed.ts';

const sh = '/bin/sh';

// invariant: every script of a file runs as the user, bytes read as bytes (`LC_ALL=C`), what it makes closed to
// others (`umask 077`). `into` walks the folders of a path from `$HOME` one by one, makes each that is missing and
// refuses one that is a link, so nothing is written through a link to anywhere else. A sum is a sha256. A default's
// script opens with these lines alone.
export const asFound = [
    'set -eu',
    'LC_ALL=C; export LC_ALL',
    'umask 077',
    `fail() { printf 'spwn: %s\\n' "$1" >&2; exit 1; }`,
    `sum() { if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi | cut -d' ' -f1; }`,
    `into() { walk=$HOME; rest=$1; while [ "$rest" != "\${rest#*/}" ]; do walk="$walk/\${rest%%/*}"; rest=\${rest#*/}; [ ! -L "$walk" ] || fail "$walk is a link: nothing is written through it"; [ -d "$walk" ] || mkdir "$walk"; done; }`,
];

// value: the same for a file or a merge, whose programs are the system's own.
export const prelude = [ownPath, ...asFound];

// invariant: a whole file lands only where the plan saw it land: where nothing was, over nothing; over the file Spwn
// placed, only while its bytes are still the ones Spwn wrote (`was`, their sha256). Never through a link, never over a
// folder. It lands whole by a rename beside it, then its mark is written: a step cut short leaves the old file or the
// new one, and at worst a file with no mark, which Spwn then takes for the owner's and leaves.
const placing = [
    'act=file-place',
    ...prelude,
    'f="$HOME/$1" m="$HOME/$2" mode=$3',
    'IFS= read -r was; IFS= read -r line',
    'into "$1"; into "$2"',
    '[ ! -L "$f" ] || fail "~/$1 is a link: nothing is written through it"',
    'if [ -z "$was" ]; then',
    '  [ ! -e "$f" ] || fail "~/$1 is there, and was not when the plan was read"',
    'else',
    '  { [ -f "$f" ] && [ "$(sum < "$f")" = "$was" ]; } || fail "~/$1 is no longer the file Spwn placed"',
    'fi',
    't=$(mktemp "$f.XXXXXX")',
    `trap 'rm -f "$t"' EXIT`,
    'cat > "$t"',
    '[ "$(sum < "$t")" = "$(printf %s "$line" | cut -d" " -f3)" ] || fail "the text of ~/$1 did not come whole"',
    'chmod "$mode" "$t"',
    'mv -f "$t" "$f"',
    `printf '%s\\n' "$line" > "$m"`,
].join('\n');

// invariant: a whole file is taken back only while its mark, read when the step runs, names the plugin it is taken
// back for and this very path, and only while its bytes are still the ones Spwn wrote; one the owner edited since is
// his and stays. The mark is forgotten either way.
const unplacing = [
    'act=file-unplace',
    ...prelude,
    'f="$HOME/$1" m="$HOME/$2" p=$3',
    '[ -f "$m" ] || exit 0',
    'read -r o _s c k r < "$m" || :',
    '{ [ "$o" = "$p" ] && [ "$k" = file ] && [ "$r" = "$1" ]; } || exit 0',
    'if [ ! -L "$f" ] && [ -f "$f" ] && [ "$(sum < "$f")" = "$c" ]; then rm -f "$f"; fi',
    'rm -f "$m"',
].join('\n');

// value: the line numbers of the two markers in a file, each every line that is exactly the marker.
const found = [
    `nb=$(grep -a -n -x -F -e "$b" "$src" | cut -d: -f1)`,
    `ne=$(grep -a -n -x -F -e "$e" "$src" | cut -d: -f1)`,
];

// value: whether the markers found are one start before one end.
const paired =
    '{ [ -n "$nb" ] && [ -n "$ne" ] && case "$nb$ne" in *[!0-9]*) false;; esac && [ "$nb" -lt "$ne" ]; }';

// invariant: a block is the only part of the owner's file Spwn writes. Where the file holds none and the plan saw
// none, it is written after his last line, or before his first for ssh; where it holds the one Spwn wrote, its lines
// still the ones Spwn wrote (`was`), it is written again in its place. Anything else stops the step with the file as
// it was: a block the plan did not see, one the owner edited, markers that do not pair, a link, a folder. The new text
// is built beside the file from his bytes, cut by whole lines with `head` and `tail`, never read through a program
// that rewrites a line; then, before it replaces his file, the block is cut out of it again and what is left is
// compared, byte for byte, with what he had: one byte of his changed and nothing is written. A file with no line end
// at its end gets one before the block, which the mark remembers (`block+nl`) with, on its second line, the sha256 of
// every byte then before the block, his and that line end: the taking back removes the line end only under that sum.
const blocking = [
    'act=file-block',
    ...prelude,
    'f="$HOME/$1" b=$2 e=$3 at=$4 m="$HOME/$5" p=$6 s=$7',
    heard,
    'IFS= read -r was; heard; body=$heard',
    'into "$1"; into "$5"',
    '[ ! -L "$f" ] || fail "~/$1 is a link: nothing is written through it"',
    '{ [ ! -e "$f" ] || [ -f "$f" ]; } || fail "~/$1 is no file"',
    'src=$f; [ -e "$f" ] || src=/dev/null',
    't=$(mktemp "$f.XXXXXX"); r=$(mktemp "$f.XXXXXX")',
    `trap 'rm -f "$t" "$r"' EXIT`,
    'if [ -e "$f" ]; then cp -p "$f" "$t"; fi',
    `block() { printf '%s\\n%s\\n%s\\n' "$b" "$body" "$e"; }`,
    'kind=block pre=',
    ...found,
    'if [ -z "$nb" ] && [ -z "$ne" ]; then',
    '  [ -z "$was" ] || fail "the block of $p is gone from ~/$1 since the plan was read"',
    '  if [ "$at" = top ]; then',
    '    cat "$src" > "$r"; { block; cat "$src"; } > "$t"',
    '  else',
    `    if [ -s "$src" ] && [ "$(tail -c 1 "$src" | wc -l)" -eq 0 ]; then kind=block+nl; { cat "$src"; printf '\\n'; } > "$r"; pre=$(sum < "$r"); else cat "$src" > "$r"; fi`,
    '    { cat "$r"; block; } > "$t"',
    '  fi',
    'else',
    `  ${paired} || fail "the markers of $p do not pair in ~/$1"`,
    '  [ -n "$was" ] || fail "~/$1 holds a block of $p that was not there when the plan was read"',
    '  [ "$(head -n "$((ne - 1))" "$src" | tail -n "+$((nb + 1))" | sum)" = "$was" ] || fail "the block of $p in ~/$1 is no longer as Spwn wrote it"',
    '  before() { if [ "$nb" -gt 1 ]; then head -n "$((nb - 1))" "$src"; fi; }',
    '  { before; tail -n "+$((ne + 1))" "$src"; } > "$r"',
    '  { before; block; tail -n "+$((ne + 1))" "$src"; } > "$t"',
    '  if [ -f "$m" ]; then read -r _o _s _c k _r < "$m" || :; [ "$k" != block+nl ] || { kind=block+nl; pre=$(sed -n 2p "$m"); }; fi',
    'fi',
    'src=$t',
    ...found,
    `${paired} || fail "the bytes outside the markers would change in ~/$1: nothing is written"`,
    '{ if [ "$nb" -gt 1 ]; then head -n "$((nb - 1))" "$t"; fi; tail -n "+$((ne + 1))" "$t"; } | cmp -s - "$r" || fail "the bytes outside the markers would change in ~/$1: nothing is written"',
    'mv -f "$t" "$f"',
    `{ printf '%s %s %s %s %s\\n' "$p" "$s" "$(printf '%s\\n' "$body" | sum)" "$kind" "$1"; if [ -n "$pre" ]; then printf '%s\\n' "$pre"; fi; } > "$m"`,
].join('\n');

// invariant: a block is taken back only while its mark, read when the step runs, names the plugin it is taken back
// for and this very file, and only while its lines are still the ones Spwn wrote: it is cut whole, from its start
// marker to its end marker, every other byte kept. The line end Spwn added before it goes with it only while it is
// still Spwn's to take: nothing follows the block, and every byte before the block still sums to what the mark's
// second line says was there when Spwn added it; one byte of his changed before the block, or a mark with no such
// line, and the block alone is cut. A block the owner edited is his and stays; one he took out is gone already. The
// mark is forgotten either way; markers that do not pair stop the step, the file and the mark as they were.
const unblocking = [
    'act=file-unblock',
    ...prelude,
    'f="$HOME/$1" b=$2 e=$3 m="$HOME/$4" p=$5',
    '[ -f "$m" ] || exit 0',
    'read -r o _s c k r < "$m" || :',
    '{ [ "$o" = "$p" ] && [ "$r" = "$1" ]; } || exit 0',
    'case "$k" in block|block+nl) ;; *) exit 0;; esac',
    'if [ ! -L "$f" ] && [ -f "$f" ]; then',
    '  src=$f',
    ...found.map((line) => `  ${line}`),
    '  if [ -n "$nb" ] || [ -n "$ne" ]; then',
    `    ${paired} || fail "the markers of $p do not pair in ~/$1"`,
    '    if [ "$(head -n "$((ne - 1))" "$f" | tail -n "+$((nb + 1))" | sum)" = "$c" ]; then',
    '      t=$(mktemp "$f.XXXXXX"); r=$(mktemp "$f.XXXXXX")',
    `      trap 'rm -f "$t" "$r"' EXIT`,
    '      cp -p "$f" "$t"',
    '      { if [ "$nb" -gt 1 ]; then head -n "$((nb - 1))" "$f"; fi; tail -n "+$((ne + 1))" "$f"; } > "$r"',
    '      pre=$(sed -n 2p "$m")',
    '      if [ "$k" = block+nl ] && [ -n "$pre" ] && [ "$nb" -gt 1 ] && [ "$(tail -n "+$((ne + 1))" "$f" | wc -c)" -eq 0 ] && [ "$(head -n "$((nb - 1))" "$f" | sum)" = "$pre" ]; then',
    '        head -c "$(($(wc -c < "$r") - 1))" "$r" > "$t"',
    '      else',
    '        cat "$r" > "$t"',
    '      fi',
    '      mv -f "$t" "$f"',
    '    fi',
    '  fi',
    'fi',
    'rm -f "$m"',
].join('\n');

function lineCount(text: string): number {
    if (text === '') {
        return 0;
    }
    return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

// invariant: the step that places a whole file says, in the words a person approves and the plan's digest reads, the
// path, the mode, the whole sha256 of the bytes that land, and every line that comes or goes: all of them where
// nothing is, and against the text Spwn placed before (`before`, whose sha256 the step holds the file to when it runs)
// where it writes over its own. The lines it draws are the plugin's and Spwn's, never a byte of the owner's. The text
// is the step's input (`fed`).
export function placesFile(
    owner: { readonly plugin: string; readonly sum: string },
    file: Whole,
    before?: { readonly holds: string; readonly text: string },
): Step {
    const line = markLine({
        holds: file.holds,
        kind: 'file',
        plugin: owner.plugin,
        rel: file.rel,
        sum: owner.sum,
    });
    const head = `${owner.plugin}: place ~/${file.rel}, ${String(lineCount(file.text))} lines, mode ${file.mode}, sha256 ${file.holds}${before === undefined ? '' : ', over the one Spwn placed before'}`;
    const change = changeOf(before?.text ?? '', file.text);
    return writes(
        [change.length === 0 ? head : `${head}:`, ...change].join('\n'),
        [sh, '-c', placing, 'sh', file.rel, file.mark, file.mode],
        `~/${file.rel}`,
        `~/${file.mark}`,
    ).given(fed([before?.holds ?? '', line], file.text));
}

export function unplacesFile(plugin: string, rel: string, mark: string): Step {
    return writes(
        `${plugin}: take back ~/${rel}, while it is as Spwn placed it`,
        [sh, '-c', unplacing, 'sh', rel, mark, plugin],
        `~/${rel}`,
        `~/${mark}`,
    );
}

// value: the step that keeps a plugin's block in one of the owner's four files; its words show the very lines written
// between the markers, so the plan shows the block (ADR-024).
export function blocksFile(
    owner: { readonly plugin: string; readonly sum: string },
    given: {
        readonly into: string;
        readonly body: readonly string[];
        readonly was: string;
        readonly mark: string;
    },
): Step {
    const [begin, end] = markersOf(owner.plugin);
    const rel = given.into.slice(2);
    return writes(
        `${owner.plugin}: keep one block in ${given.into}, between Spwn's markers \`${begin}\` and \`${end}\`: ${given.body.map((line) => `\`${line.trim()}\``).join(' ')}`,
        [
            sh,
            '-c',
            blocking,
            'sh',
            rel,
            begin,
            end,
            opens(given.into) ? 'top' : 'end',
            given.mark,
            owner.plugin,
            owner.sum,
        ],
        given.into,
        `~/${given.mark}`,
    ).given(whole([given.was], given.body.join('\n')));
}

export function unblocksFile(plugin: string, into: string, mark: string): Step {
    const [begin, end] = markersOf(plugin);
    return writes(
        `${plugin}: take back its block from ${into}, between Spwn's markers, while it is as Spwn wrote it`,
        [sh, '-c', unblocking, 'sh', into.slice(2), begin, end, mark, plugin],
        into,
        `~/${mark}`,
    );
}
