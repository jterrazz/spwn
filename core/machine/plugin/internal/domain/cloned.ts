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

// invariant: a fetch of a skill ends within five minutes and 512 MiB, watched beside it since git has no such limits.
export const fetchingSkill = [
    '"$git" -C "$tmp/repo" fetch -q --depth 1 "$url" "$commit" & pid=$!',
    '(',
    '    left=300',
    `    while [ "$left" -gt 0 ] && size=$(du -sk "$tmp/repo" | cut -f1) && [ "\${size:-0}" -le 524288 ]; do`,
    '        sleep 1',
    '        left=$((left - 1))',
    '    done',
    '    : > "$tmp/over"',
    '    kill "$pid"',
    ') > /dev/null 2>&1 & watch=$!',
    'got=0',
    'wait "$pid" || got=$?',
    'kill "$watch" 2>/dev/null || :',
    'if [ -e "$tmp/over" ]; then echo "$url could not be fetched whole within 5 minutes and 512 MiB" >&2; exit 1; fi',
    '[ "$got" = 0 ] || exit 1',
];
