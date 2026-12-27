// value: the exit of a program that was still waiting at its end.
export const ended = 124;

// value: how a machine names its own start: another name at each start, one name for all where it gives none.
const start =
    'echo "start $(cat /proc/sys/kernel/random/boot_id 2>/dev/null || sysctl -n kern.bootsessionuuid 2>/dev/null || echo up)';

// value: the start a line names and, for a program, the folder it lives beside; none when the line says anything else:
// what reaches a machine has words of its own.
export function startIn(line: string): undefined | { folder?: string; name: string } {
    const said = /^start (?<name>\S+)(?: (?<folder>\/.+))?$/u.exec(line.trim())?.groups;
    return said?.name === undefined
        ? undefined
        : { name: said.name, ...(said.folder === undefined ? {} : { folder: said.folder }) };
}

// value: what asks a machine which start it is in.
export const starting: readonly string[] = ['sh', '-c', `${start}"`];

const quoted = (script: string): string => `'${script.replaceAll("'", String.raw`'\''`)}'`;

// value: what makes a group of its own for each job: `setsid`, or the shell where there is none that runs. A program is
// ended alone where neither can.
const leading = 'g=setsid; { setsid true || { g=; set -m; }; } 2>/dev/null';

// invariant: one line of the pipe or its end, the end of the starter's input when that one is held open, or the time:
// each wakes the guard once, and only a guard whose folder still stands is ever signalled.
const watch = `end() { [ ! -e "$d" ] || kill -USR1 "$g"; }; n=$1 g=$2 d=$3
{ sleep "$n"; end; } &
{ read -r x && { cat; end; }; } <&4 &
read -r x; end; wait`;

// invariant: a leader is ended before its group, so it starts nothing more meanwhile, by the one signal nothing refuses.
// What a child was starting at that instant joins its group after the signal, and that child may outlive its leader, so
// a group is signalled again until none of it answers, for a second at most: a machine may never reap its dead, which
// still answer. Its folder goes last, once the program is gone: a folder that is no longer there is the proof of it.
const guard = `d=$1 n=$2; shift 2
gone() { kill -KILL "$1"; kill -KILL "-$1"; wait "$1"
for t in 0 0 .01 .05 .1 .3 .5; do kill -KILL "-$1" || break; sleep "$t"; done; }
trap 'trap "" USR1; gone "\${w:-$!}"; gone "$p"; rm -r "$d"; exit ${String(ended)}' USR1
exec 5<>"$d/over"
${start} $d" >&2
${leading}
$g "$@" </dev/null 3<&- 4<&- 5<&- & p=$!
exec 2>/dev/null
$g sh -c ${quoted(watch)} sh "$n" $$ "$d" <&3 3<&- 5<&- >/dev/null & w=$!
exec >/dev/null
wait "$p"; e=$?
trap '' USR1; gone "$w"; rm -r "$d"; exit "$e"`;

// invariant: the program lives beside its starter and never under it: only the starter holds the writing end of the pipe,
// so whatever ends the starter, even the signal no trap sees, ends the pipe, and the pipe ends the program.
// value: the first line of its errors is the start its machine is in and its folder, as the program begins.
const script = `n=$1; shift
d=$(mktemp -d) && mkfifo "$d/held" "$d/over" || exit 125
exec 3<>"$d/held" 4<&0
${leading}
$g sh -c ${quoted(guard)} sh "$d" "$n" "$@" 3<"$d/held" &
trap 'exec 3<&-; wait; exit 143' HUP INT TERM
exec 2>/dev/null
wait "$!"`;

// value: a program held to so many seconds by its machine: it exits as it exits, or `ended` once its time is over.
export function bounded(seconds: number, command: readonly string[]): readonly string[] {
    return ['sh', '-c', script, 'sh', String(seconds), ...command];
}

// value: what asks the program of a folder to end, waits for its guard to go, and exits 0 once that folder is no more.
export function ending(folder: string): readonly string[] {
    const asks = '{ echo 1<>"$1/held"; cat "$1/over"; } 2>/dev/null; [ ! -e "$1" ]';
    return ['sh', '-c', asks, 'sh', folder];
}
