// invariant: git, the one the script chose (`ownGit`), runs with none of the person's configuration but what signs them in: `credential.*`, whose helper a
// private source needs, and `http.*`, their proxy and certificates. Every other key is left out, since one such as
// `core.fsmonitor`, `core.sshCommand` or a filter names a program git would run. The keys are copied in their order,
// into a file of the step's own folder that goes with it, and no value is a word of a command.
export const signingIn = [
    'cfg="$tmp/gitconfig"',
    '(umask 077; : > "$cfg")',
    `esc() { sed 's/[\\\\]/&&/g; s/"/\\\\"/g'; }`,
    `"$git" -C "$tmp" config --name-only --get-regexp '^(credential|http)[.]' 2>/dev/null | awk '!seen[$0]++' | while IFS= read -r key; do`,
    `    section=\${key%%.*} last=\${key##*.}`,
    `    sub=\${key#"$section."} sub=\${sub%"$last"} sub=\${sub%.}`,
    `    if [ -n "$sub" ]; then printf '[%s "%s"]\\n' "$section" "$(printf '%s' "$sub" | esc)"; else printf '[%s]\\n' "$section"; fi`,
    `    "$git" -C "$tmp" config --get-all "$key" | esc | sed "s/^/  $last = \\"/; s/$/\\"/"`,
    'done >> "$cfg"',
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
