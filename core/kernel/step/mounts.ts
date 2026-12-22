// value: how the reading ends when a disk or another folder is mounted at the folder or anywhere in it.
export const mountedIn = 4;

// value: how it ends when what is mounted could not be read or understood, which is never taken for nothing.
export const mountsUnread = 5;

// invariant: Linux writes a backslash, a space, a tab and a line break of a mounted path as `\134`, `\040`, `\011` and
// `\012`, so the folder is written the same way before the two are compared, letter by letter.
const written = [
    `tab=$(printf '\\t'); line='\n'; way=; rest=$here`,
    `while [ -n "$rest" ]; do one=\${rest%"\${rest#?}"}; rest=\${rest#?}; case "$one" in`,
    `('\\') way="$way"'\\134';; (' ') way="$way"'\\040';; ("$tab") way="$way"'\\011';; ("$line") way="$way"'\\012';; (*) way="$way$one";;`,
    'esac; done',
];

// invariant: a Mac lists each mount as `<what> on <where> (<how>)`, its path as it is, so a folder whose own path holds
// a line break is not told. The folder is compared with the start of the whole place, never with a part of it.
const mac = [
    `case "$here" in (*'\n'*) exit ${String(mountsUnread)};; esac`,
    `list=$(/sbin/mount) && [ -n "$list" ] || exit ${String(mountsUnread)}`,
    "set -f; IFS='\n'",
    `for line in $list; do case "\${line% (*}" in (*" on $here"|*" on $here/"*) exit ${String(mountedIn)};; (*" on /"*) ;; (*) exit ${String(mountsUnread)};; esac; done; exit 0`,
];

// value: the function `mounted` of a shell script, `$1` a folder: it ends well when nothing is mounted at it or in it,
// and else as said above. It runs in a shell of its own, so it changes no variable and no folder of the script.
// invariant: a folder of the same disk mounted elsewhere looks like any folder to `find`, to `rm` and to a device
// number, so what removes a tree asks the system's own list first. A list that cannot be read, that is empty or that
// holds a line with no path is a doubt.
export const mounts = [
    'mounted() (',
    'LC_ALL=C; export LC_ALL',
    `cd -P -- "$1" && here=$(pwd -P && echo x) || exit ${String(mountsUnread)}; here=\${here%?x}`,
    'if [ "$(/usr/bin/uname -s 2> /dev/null)" = Darwin ]; then',
    ...mac,
    'fi',
    `[ -r /proc/self/mountinfo ] || exit ${String(mountsUnread)}`,
    ...written,
    `seen=; while read -r a b c d on e || [ -n "$a" ]; do case "$on" in ("$way"|"$way"/*) exit ${String(mountedIn)};; (/*) ;; (*) exit ${String(mountsUnread)};; esac; [ -n "$e" ] || exit ${String(mountsUnread)}; seen=1; done < /proc/self/mountinfo`,
    `[ -n "$seen" ] || exit ${String(mountsUnread)}`,
    ')',
].join('\n');
