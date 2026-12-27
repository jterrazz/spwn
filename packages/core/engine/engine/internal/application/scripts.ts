import { enough } from './many.ts';
import { most, system } from './walk.ts';

// value: how the door's words end when a program is not at the path asked: a status of its own, never a run's 1.
export const notHeld = 69;

// value: the walk from the guest's home to a plain file of one name, right under a folder of it, `$1` the folder and
// `$2` the name: a home the guest does not say is 70, a link on the way or at the file 71, a folder not there 72, no
// file 73, no plain file 74, a file of a second name 75. Each step is a folder the walk tests before it goes on, and
// no word is ever expanded as a pattern.
const walked = [
    'h=$HOME; [ -n "$h" ] && [ -d "$h" ] || exit 70',
    'set -f; p=$h; IFS=/',
    'for part in $1; do p=$p/$part; if [ -L "$p" ]; then exit 71; fi; if [ ! -d "$p" ]; then exit 72; fi; done',
    'unset IFS; f=$p/$2',
    'if [ -L "$f" ]; then exit 71; fi',
    'if [ ! -e "$f" ]; then exit 73; fi',
    'if [ ! -f "$f" ]; then exit 74; fi',
    `if [ -z "$(${system.find} "$f" -prune -type f -links 1 -print)" ]; then exit 75; fi`,
].join('\n');

// value: the read: past the bound is 76, else the bytes, in base64 so no byte is lost on the way.
export const readNamed = `${walked}\nn=$(${system.wc} -c < "$f"); if [ $((n)) -gt ${String(most)} ]; then exit 76; fi\n${system.base64} < "$f"`;

// value: the removal of the plain file the walk reached, and of nothing else.
export const removing = `${walked}\n${system.rm} -f "$f"`;

// value: whether a program is at the path, its links followed: a plain file the user may run is 0, anything else is
// the door's own status for none.
export const holding = `if [ -f "$1" ] && [ -x "$1" ]; then exit 0; fi; exit ${String(notHeld)}`;

// value: the read of many names of one folder in one command, each by the very words that read one, in a shell of its
// own: a line `:` with its status, then what it says. It ends once it said enough, one name at least.
export const readingEach = `d=$1; shift; t=0
for each in "$@"; do
o=$(set -- "$d" "$each"
${readNamed}
); s=$?
printf ':%s\\n%s\\n' "$s" "$o"
t=$((t + \${#o})); if [ "$t" -gt ${String(enough)} ]; then exit 0; fi
done`;

// value: whether a program is at each path, by the very words that ask one: a line `:` with its status for each.
export const holdingEach = `for each in "$@"; do (set -- "$each"
${holding}
); printf ':%s\\n' "$?"; done`;
