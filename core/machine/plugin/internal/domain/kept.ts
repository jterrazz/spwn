// value: the file a skill Spwn placed holds beside its `SKILL.md`: the repository, the folder and the commit it was
// taken at, then the plugin that gave it and that plugin's sum, then the sum of all the folder held when it was placed,
// which a mark of an older Spwn lacks. A folder without it is the owner's, never written over nor taken back.
export const skillMark = '.spwn-skill';

// value: the word such a mark holds in the place of the sum once the version it names cannot be had: nothing can tell
// whether that skill changed.
export const untellable = 'unknown';

// value: the file the Finder writes by itself in a folder a person opens: how it draws that folder, and nothing of theirs.
export const finders = '.DS_Store';

const summing =
    'if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi | cut -d" " -f1';

const holding = [
    `sum() { ${summing}; }`,
    'for f; do',
    `    if [ "$f" = "./${skillMark}" ]; then [ ! -L "$f" ]`,
    `    elif [ "\${f##*/}" = ${finders} ] && [ ! -L "$f" ] && [ -f "$f" ]; then :`,
    `    elif [ -L "$f" ]; then to=$(readlink "$f") && printf "l %s %s\\n" "$f" "$to"`,
    `    elif [ -d "$f" ]; then printf "d %s\\n" "$f"`,
    `    elif [ -f "$f" ] && [ -r "$f" ]; then is=f; if [ -x "$f" ]; then is=x; fi; printf "%s %s %s\\n" "$is" "$f" "$(sum < "$f")"`,
    '    else false; fi || exit 1',
    'done',
].join('\n');

// invariant: a skill's folder is as Spwn placed it only while it is a folder, no link to one, and holds the very same
// folders, links and files, of the same bytes, that run or do not. `digest` prints one sum of them all but Spwn's mark
// and the Finder's plain files; `placedAs` prints the one the mark of a folder was given, and `kept` compares the two. A
// folder that cannot be read
// whole has no sum, so it is never as placed.
export const keeping = [
    `digest() ( found=$(cd -P -- "$1" && find . -exec /bin/sh -c '${holding}' sh {} +) || exit 1; printf '%s\\n' "$found" | LC_ALL=C sort | ${summing} )`,
    `placedAs() { was=; if [ -f "$1/${skillMark}" ]; then read -r _u _f _c _o _s was < "$1/${skillMark}" || :; fi; printf '%s\\n' "$was"; }`,
    'kept() { [ -n "$2" ] && [ ! -L "$1" ] && [ "$(digest "$1" 2>/dev/null)" = "$2" ]; }',
];
