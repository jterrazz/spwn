// invariant: a process is reduced to a share and a name in the machine it runs in: what it was started with, the path
// of its program and the words it wrote over its own name never leave that machine, nor cross to this Mac.

// value: the seconds a Linux machine is read over, between two looks, and those `ps` weighs a process of a Mac over.
export const linuxOver = 3;
export const macOver = 60;

// value: what the kernel of a Linux machine counts of its processors and of each process. `grep` opens each line by the
// path it read it from, so a process whose name holds a line break is still one process.
const look = [
    'look() {',
    `grep -E '^(cpu|processes |procs_blocked )' /proc/stat || return 1`,
    `grep -s '' /proc/[0-9]*/stat`,
    'return 0; }',
].join('\n');

// value: what two looks amount to: the ticks that passed, those the processors were free, the processes begun, those
// that waited at either look and the processors; then each process at work, its ticks and the first plain word of the
// name its kernel holds. A process is told by its number and when it started: a number given again is another one.
const counted = String.raw`
/^--$/ { turn = 1; next }
/^cpu / { for (i = 2; i <= 9; i++) all[turn + 0] += $i; free[turn + 0] = $5 + $6; next }
/^cpu/ { if (turn) cores++; next }
/^processes / { begun[turn + 0] = $2; next }
/^procs_blocked / { blocked[turn + 0] = $2; next }
{ at = index($0, "/stat:"); pid = substr($0, 1, at - 1); sub(/.*\//, "", pid)
  known[turn + 0, pid] = known[turn + 0, pid] " " substr($0, at + 6); if (turn) now[pid] = 1; else then[pid] = 1 }
function told(turn, pid, line, held) {
  line = known[turn, pid]; ticks = 0; born = ""; word = ""; state = ""
  if (!match(line, /.*\)/)) return
  held = substr(line, 1, RLENGTH - 1); line = substr(line, RLENGTH + 1); sub(/^[^(]*\(/, "", held)
  split(line, of, " "); state = of[1]; ticks = of[12] + of[13]; born = of[20]
  if (match(held, /[A-Za-z0-9_.+-]+/)) word = substr(held, RSTART, RLENGTH) }
function most(a, b) { return a > b ? a : b }
END {
  for (pid in then) { told(0, pid); if (state == "D") stuck[0]++; ticked[pid] = ticks; since[pid] = born }
  for (pid in now) { told(1, pid); if (state == "D") stuck[1]++
    if (since[pid] == born) ticks -= ticked[pid]
    if (ticks > 0) out = out pid " " ticks " " word "\n" }
  waits = most(blocked[0], stuck[0]) + most(blocked[1], stuck[1])
  printf "cpu %d %d %d %d %d\n%s", all[1] - all[0], free[1] - free[0], begun[1] - begun[0], waits, cores, out }`;

// value: each process of a Linux machine by its executable's own name, else by the word its kernel holds: one that
// ended meanwhile, or that another account runs, has no executable to say. `root` is where the machine shows them.
export function linuxReduced(root: string): string {
    return [
        `awk '${counted}' | while read -r pid ticks word; do`,
        `[ "$pid" = cpu ] && { echo "cpu $ticks $word"; continue; }`,
        `name=$(readlink "${root}/$pid/exe" 2>/dev/null)`,
        `name=\${name%" (deleted)"}; name=\${name##*/}; name=\${name%%"$nl"*}`,
        '[ -n "$name" ] || name=$word',
        String.raw`printf '%s %s\n' "$ticks" "$name"`,
        'done',
    ].join('\n');
}

const opening = `export LC_ALL=C\nnl='\n'`;

export const linuxReading = [
    opening,
    look,
    'before=$(look) || exit 1',
    `sleep ${String(linuxOver)}`,
    'after=$(look) || exit 1',
    String.raw`printf '%s\n--\n%s\n' "$before" "$after" | ${linuxReduced('/proc')}`,
].join('\n');

// value: the service of macOS each virtual machine of a Mac runs in, whichever app started it.
const virtual = 'com.apple.Virtualization.VirtualMachine';

// value: each process of a Mac at work on three lines: its share of one processor, its name, and the folder of the app
// that may hold it. Every line read opens by the list it came from. The name is the one the kernel holds, whole or its
// first 16 bytes; the path is what the process says, so it is believed for the folder of an app alone, and only when
// it ends in that name. A number with two names is one of a process that wrote another's line: neither name is said.
const listed = String.raw`
{ list = $1; pid = $2; text = $0; sub(/^[a-z] +[0-9]+ /, "", text); sub(/ +$/, "", text) }
list == "s" { share[pid] = $3 }
list == "k" { if (pid in kernel) twice[pid] = 1; kernel[pid] = text }
list == "p" { path[pid] = text }
END {
  for (pid in share) if (share[pid] + 0 > 0) {
    name = (pid in twice) ? "" : kernel[pid]; last = path[pid]; sub(/.*\//, "", last); app = ""
    if (name != "" && path[pid] ~ /^\// && (last == name || (length(name) == 16 && index(last, name) == 1))) {
      at = index(path[pid], ".app/"); if (at) app = substr(path[pid], 1, at + 3)
      if (last == "VIRTUAL") name = "Virtual machine" }
    print share[pid]; print name; print app } }`.replace('VIRTUAL', virtual);

// invariant: the folder of an app is said only when it is one on the disk, so words after a program's name never pass
// for one.
export const macReduced = [
    `awk '${listed}' | while IFS= read -r share && IFS= read -r name && IFS= read -r app; do`,
    `[ -n "$app" ] && [ -d "$app" ] && { name=\${app##*/}; name=\${name%.app}; }`,
    String.raw`printf '%s %s\n' "$share" "$name"`,
    'done',
].join('\n');

export const macReading = [
    'export LC_ALL=C',
    'cores=$(sysctl -n hw.ncpu) && shares=$(ps -A -o pid=,pcpu=) && names=$(ps -A -o pid=,ucomm=) || exit 1',
    'paths=$(LC_ALL=en_US.UTF-8 ps -A -o pid=,comm=) || exit 1',
    'echo "cores $cores"',
    String.raw`tagged() { printf '%s\n' "$2" | sed "s/^ */$1 /"; }`,
    `{ tagged s "$shares"; tagged k "$names"; tagged p "$paths"; } | ${macReduced}`,
].join('\n');
