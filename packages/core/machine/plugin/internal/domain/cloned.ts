// invariant: git, the one the script chose (`ownGit`), runs with none of the person's configuration but what signs them
// in: `credential.*`, whose helper a private source needs, and `http.*`, their proxy and certificates. Every other key is
// left out, since one such as `core.fsmonitor`, `core.sshCommand` or a filter names a program git would run.
// invariant: no name and no value of a key is ever a word of a command, for either may hold a token, as an address does: they
// go from git by a pipe into a file only the person reads, of the step's own folder, that goes with it. The keys keep their
// order. A line break in a value is kept as git writes it, and a key with no value at all, which is true, stays without one.
export const signingIn = [
    'cfg="$tmp/gitconfig"',
    '(',
    '    umask 077',
    '    : > "$cfg"',
    `    "$git" -C "$tmp" config -z --get-regexp '^(credential|http)[.]' 2>/dev/null | tr '\\000\\n' '\\n\\001' | LC_ALL=C awk '`,
    String.raw`        function quoted(text) { gsub(/["\\]/, "\\\\&", text); gsub(/\001/, "\\n", text); return "\"" text "\"" }`,
    '        {',
    String.raw`            cut = index($0, "\001"); name = cut ? substr($0, 1, cut - 1) : $0`,
    '            match(name, /[^.]*$/); last = substr(name, RSTART); dot = index(name, ".")',
    '            part = substr(name, dot + 1, RSTART - dot - 2)',
    '            print "[" substr(name, 1, dot - 1) (part == "" ? "" : " " quoted(part)) "]"',
    String.raw`            print "\t" last (cut ? " = " quoted(substr($0, cut + 1)) : "")`,
    `        }' >> "$cfg"`,
    ')',
];

// invariant: a shell just forked may still hold the traps of this one, and would lose a TERM, so the watch is ended by
// KILL alone, then waited for: a script never waits for its watch as long as its limit.
const unwatched = '{ kill -KILL "$watch" && wait "$watch"; } 2> /dev/null || :';

// invariant: a fetch of a skill ends within five minutes and 512 MiB, watched beside it since git has no such limits, and
// ends well only once it holds the very commit asked. Git says why it failed in its own words, never in a language's.
export const fetchingSkill = [
    'fetched() {',
    '    LC_ALL=C "$git" -C "$tmp/repo" fetch -q --depth 1 "$1" "$2" & pid=$!',
    '    (',
    '        left=300',
    `        while [ "$left" -gt 0 ] && size=$(du -sk "$tmp/repo" | cut -f1) && [ "\${size:-0}" -le 524288 ]; do`,
    '            sleep 1',
    '            left=$((left - 1))',
    '        done',
    '        : > "$tmp/over"',
    '        kill "$pid"',
    '    ) > /dev/null 2>&1 & watch=$!',
    '    got=0',
    '    wait "$pid" 2> /dev/null || got=$?',
    '    pid=',
    `    ${unwatched}`,
    '    watch=',
    '    if [ -e "$tmp/over" ]; then echo "$1 could not be fetched whole within 5 minutes and 512 MiB" >&2; return 1; fi',
    '    [ "$got" = 0 ] && [ "$("$git" -C "$tmp/repo" rev-parse FETCH_HEAD)" = "$2" ]',
    '}',
    // value: the folder of the commit just fetched, written whole in a folder of the step's own.
    'extracted() { mkdir "$tmp/$1" && "$git" -C "$tmp/repo" archive --format=tar FETCH_HEAD -- "$2" 2> /dev/null | tar -x -C "$tmp/$1" 2> /dev/null; }',
];

// value: how the folder a fetch is made in is named, beside the skill it is for.
const fetches = '.spwn-skill';

// invariant: what no trap can take, the folder of a fetch the system killed, goes at the next one: only a folder named so,
// of this person, that holds the files of a fetch, whose shell is gone or that is an hour old. Only the files Spwn itself
// writes there go, then the folder if nothing else is in it. It never fails the fetch that sweeps.
const sweeping = [
    'swept() (',
    `    for old in "$parent"/${fetches}.??????; do`,
    '        if [ -L "$old" ] || [ ! -d "$old" ] || [ ! -O "$old" ]; then continue; fi',
    '        if [ ! -f "$old/gitconfig" ] && [ ! -f "$old/pid" ]; then continue; fi',
    '        by=; if [ -f "$old/pid" ]; then read -r by < "$old/pid" || :; fi',
    '        case $by in *[!0-9]*) by= ;; esac',
    '        if [ -z "$by" ] || kill -0 "$by"; then [ -n "$(find "$old" -prune -mmin +60)" ] || continue; fi',
    '        mounted "$old" || continue',
    '        for one in gitconfig pid mark over repo new said was; do rm -rf "$old/$one"; done',
    '        rmdir "$old"',
    '    done',
    ') > /dev/null 2>&1',
];

// invariant: a script stopped by a signal ends its fetch, and its folder goes with the file that may hold a token: a shell
// need not run what waits for its exit when a signal ends it.
export const fetchingFolder = [
    ...sweeping,
    'swept || :',
    'tmp= pid= watch=',
    `trap '[ -z "$tmp" ] || rm -rf "$tmp"' EXIT`,
    `trap 'if [ -n "$pid" ]; then kill "$pid" 2> /dev/null || :; wait "$pid" 2> /dev/null || :; fi; [ -z "$watch" ] || kill -KILL "$watch" 2> /dev/null || :; exit 1' HUP INT TERM`,
    `tmp=$(mktemp -d "$parent/${fetches}.XXXXXX")`,
    'echo "$$" > "$tmp/pid"',
];
