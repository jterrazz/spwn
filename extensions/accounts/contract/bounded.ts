// value: the exit of a program that was still waiting at its end.
export const ended = 124;

// invariant: the timer ends the program itself when nothing is left to tell, so a program whose starter was killed ends
// all the same; and one that ends first, or is asked to stop, leaves no timer behind.
// invariant: a program is ended by the one signal it cannot refuse, and its starter leaves only once it is gone.
// invariant: the traps are set before anything starts, and `$!` stands for what began but has no name yet: a starter asked
// to stop in its first instant leaves nothing behind either.
const script = `n=$1; shift
stop() { trap '' HUP INT TERM USR1; kill "$!"; kill -KILL "\${p:-$!}"; wait "\${p:-$!}"; exit "$1"; } 2>/dev/null
p=; trap 'stop ${String(ended)}' USR1; trap 'stop 143' HUP INT TERM
"$@" & p=$!
( trap 'kill "$s" 2>/dev/null; exit' TERM; sleep "$n" & s=$!; wait "$s"; kill -USR1 $$; kill -KILL "$p" ) </dev/null >/dev/null 2>&1 & w=$!
wait "$p"; e=$?
kill "$w" 2>/dev/null
exit "$e"`;

// value: a program held to so many seconds by its machine: it exits as it exits, or `ended` once its time is over.
export function bounded(seconds: number, command: readonly string[]): readonly string[] {
    return ['sh', '-c', script, 'sh', String(seconds), ...command];
}
