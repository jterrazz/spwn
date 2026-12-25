// value: the exit of a program that was still waiting at its end.
export const ended = 124;

// invariant: the timer ends the program itself when nothing is left to tell, so a program whose starter was killed ends
// all the same; and one that ends first, or is asked to stop, leaves no timer behind.
const script = `n=$1; shift
"$@" & p=$!
( trap 'kill "$s" 2>/dev/null; exit' TERM; sleep "$n" & s=$!; wait "$s"; kill -USR1 $$; kill -KILL "$p" ) </dev/null >/dev/null 2>&1 & w=$!
trap 'kill -KILL "$p" 2>/dev/null; exit ${String(ended)}' USR1
trap 'kill "$p" "$w" 2>/dev/null; exit 143' HUP INT TERM
wait "$p"; e=$?
kill "$w" 2>/dev/null
exit "$e"`;

// value: a program held to so many seconds by its machine: it exits as it exits, or `ended` once its time is over.
export function bounded(seconds: number, command: readonly string[]): readonly string[] {
    return ['sh', '-c', script, 'sh', String(seconds), ...command];
}
