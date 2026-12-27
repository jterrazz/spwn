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

// invariant: a disk of a Mac takes one folder by many spellings (letters of another case, an accent in one mark or two,
// `/System/Volumes/Data` before it), and `pwd -P` keeps the one it was given. So a Mac tells the folder by its device and
// its number, as `stat` says them past any link, and looks for them in every folder above each place its list names; it never relies on
// letters to say that nothing is there. A folder of another disk than the one above it is itself where a disk is mounted.
const numbers = "/usr/bin/stat -L -f '%d:%i'";
const mac = [
    `list=$(/sbin/mount) && [ -n "$list" ] || exit ${String(mountsUnread)}`,
    `me=$(${numbers} . 2> /dev/null) && up=$(${numbers} .. 2> /dev/null) || exit ${String(mountsUnread)}`,
    `case "$me|$up" in (?*:?*\\|?*:?*) ;; (*) exit ${String(mountsUnread)};; esac`,
    `[ "\${me%%:*}" = "\${up%%:*}" ] || exit ${String(mountedIn)}`,
    "set -f; set --; IFS='\n'",
    `for line in $list; do line=\${line% (*}; case "$line" in (*" on /"*) ;; (*) exit ${String(mountsUnread)};; esac`,
    `while :; do case "$line" in (*" on /"*) ;; (*) break;; esac; line=\${line#*" on /"}; at=/$line`,
    `[ "$at" != "$here" ] || exit ${String(mountedIn)}`,
    `while at=\${at%/*}; [ -n "$at" ]; do set -- "$@" "$at"; done; done; done`,
    `above=$(${numbers} "$@" / 2> /dev/null); [ -n "$above" ] || exit ${String(mountsUnread)}`,
    `for one in $above; do [ "$one" != "$me" ] || exit ${String(mountedIn)}; done; exit 0`,
];

// value: the function `mounted` of a shell script, `$1` a folder: it ends well when nothing is mounted at it or in it,
// and else as said above. It runs in a shell of its own, so it changes no variable and no folder of the script.
// invariant: a folder of the same disk mounted elsewhere looks like any folder to `find`, to `rm` and to a device
// number, so what removes a tree asks the system's own list first. A list that cannot be read, that is empty or that
// holds a line with no path is a doubt.
// value: with it comes the function `removed`, `$1` what goes, whole.
// invariant: it empties no disk. It asks `mounted` again from inside the folder, so nothing goes from one that is itself
// where a disk is mounted, and `find` then stays on the disk it began on, even past one `mounted` did not tell. `rm` has no such word on
// every system: a Mac, GNU and busybox each spell it their own way or not at all, and all take these. How `find` ended
// says nothing (busybox ends well with files left): the folder itself goes last, by a call that refuses one that still holds something.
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
    'removed() {',
    'if [ -L "$1" ] || [ ! -d "$1" ]; then /bin/rm -f -- "$1"; return; fi',
    '( cd -P -- "$1" || exit',
    'mounted . || { why=$?; echo "nothing of $1 was removed: something is mounted there, or what is mounted could not be read" >&2; exit "$why"; }',
    '/usr/bin/find . -xdev -mindepth 1 -delete; exit 0 ) || return',
    '/bin/rmdir -- "$1"',
    '}',
].join('\n');
