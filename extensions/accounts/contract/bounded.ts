// value: the exit of a program that was still waiting at its end.
export const ended = 124;

// value: the name a machine gives its own start, another at each start, or one word for all where it gives none.
const start =
    'cat /proc/sys/kernel/random/boot_id 2>/dev/null || sysctl -n kern.bootsessionuuid 2>/dev/null || echo up';

// value: what asks a machine which start it is in.
export const starting: readonly string[] = ['sh', '-c', start];

// invariant: a program and all it started end together, at its time, when its starter is asked to stop, and within a
// second or so of a starter that was killed: the program leads a group of its own, and the group is ended by the one
// signal nothing refuses. `setsid` makes the group; a Mac has none, and its shell makes one for each job.
// invariant: a leader is ended before its group, so it starts nothing more meanwhile, and one that has not made its
// group yet is ended too. A program that ends by itself takes only its timer with it.
// invariant: the traps are set before anything starts, and `$!` stands for what began but has no name yet: a starter asked
// to stop in its first instant leaves nothing behind either.
// value: the first line of its errors is the start its machine is in: the machine answers, and the program begins.
const script = `n=$1; shift
gone() { [ -z "$1" ] || { kill -KILL "$1"; kill -KILL "-$1"; }; } 2>/dev/null
stop() { trap '' HUP INT TERM USR1; gone "\${w:-$!}"; gone "\${p:-$!}"; wait; exit "$1"; } 2>/dev/null
p=; w=; trap 'stop ${String(ended)}' USR1; trap 'stop 143' HUP INT TERM
{ ${start}; } >&2
g=setsid; command -v setsid >/dev/null || { g=; set -m; }
$g "$@" </dev/null & p=$!
$g sh -c 'while [ "$1" -gt 0 ] && kill -0 "$2"; do sleep 1; set -- $(($1 - 1)) "$2" "$3"; done
kill -USR1 "$2"; kill -KILL "$3"; kill -KILL "-$3"' sh "$n" $$ "$p" </dev/null >/dev/null 2>&1 & w=$!
wait "$p"; e=$?
exec 2>/dev/null
gone "$w"
exit "$e"`;

// value: a program held to so many seconds by its machine: it exits as it exits, or `ended` once its time is over.
export function bounded(seconds: number, command: readonly string[]): readonly string[] {
    return ['sh', '-c', script, 'sh', String(seconds), ...command];
}
