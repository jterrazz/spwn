// value: what keeps, by the source it names, the second each source last answered whole: an address and a suite, with no
// word of the file apt asked it for. A source that was refused keeps the second it had, and so does each when a list
// was lost, under every form apt asked it in, or apt names an error.
export const answered = [
    '{ how = $1; sub(/:.*/, "", how); what = $0; sub(/^[^ ]* /, "", what) }',
    String.raw`FILENAME == "said" { release = sub(/ (InRelease|Release|Release.gpg)( \[[^]]*\])?$/, "", what)`,
    'if (how == "E") broken = 1',
    'if (how == "Err") { if (release) lost[what] = 1; else gone[what] = 1 }',
    String.raw`if (how == "Hit" || how == "Get") { if (release) came[what] = 1; else { sub(/ \[[^]]*\]$/, "", what); delete gone[what] } } next }`,
    '{ at[what] = $1 }',
    'END { for (one in gone) broken = 1; for (one in came) if (!broken && !(one in lost)) at[one] = now; for (one in at) print at[one], one }',
].join('\n');
