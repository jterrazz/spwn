import { crowded, mostCopied } from './copy.ts';
import { archives, aside, left, returning, sweeping } from './leftovers.ts';
import { placed, unseen } from './placed.ts';

// value: what a script says of a file: its size, its sum by the program the machine has, a Linux's or a Mac's, its bits
// of permission, and `seen`, its size, its bits and what changes when anything writes it: its number, and when its bytes
// and its marks last changed. A machine with neither program says no sum: the size alone is then compared, and that is said.
const told = `size() { wc -c <"$1" | tr -d ' '; }
sum() { { sha256sum <"$1" || shasum -a 256 <"$1"; } 2>/dev/null | cut -c 1-64; }
mode() { m=$(stat -L -c %a -- "$1" 2>/dev/null || stat -L -f %Lp -- "$1") && printf '000%s' "$m" | tail -c 3; }
seen() {
  n=$(size "$1") && [ -n "$n" ] && m=$(mode "$1") || return 1
  k=$({ stat -L -c '%i %y %z' -- "$1" || stat -L -f '%i %Fm %Fc' -- "$1"; } 2>/dev/null | tr ' ' _)
  printf '%s %s %s' "$n" "$m" "\${k:--}"
}
`;

// value: `room`, the bytes free on the disk a folder is on, by the columns every `df` prints; nothing when it says none.
const roomy = `room() {
  k=$(df -Pk -- "$1" 2>/dev/null | sed -n '$s/.*[[:space:]]\\([0-9][0-9]*\\)[[:space:]][[:space:]]*[0-9][0-9]*%[[:space:]].*/\\1/p')
  [ -z "$k" ] || echo $((k * 1024))
}
`;

// value: what is said of a copy no sum could be compared for.
export const unsummed =
    'the copy was checked by its size alone: the machine has no program that sums its bytes';

// value: what a source of a machine is: a file ends 23, as `seen` says it, none of its bytes read; a folder is archived
// whole into `archive`, in a folder named by the copy's id, whose path is printed after the size, the sum and the bits of
// that archive; nothing there ends 20, and what a copy keeps aside of it is said. An archive past the bytes a copy may carry is not
// summed, its sum said `-` as one no program could make. A Mac's tar is asked for the files alone, never for the ones
// it makes up to hold their marks.
// invariant: the archive goes with the script that made it unless its path was told whole, so a copy cut leaves none
// but one a kill left, which the next copy of a folder of the machine takes away.
export const packer = `id=$2; ended=$3; others=$4
${placed}${unseen}${told}${sweeping}${aside}facts() {
  n=$(size "$1") && [ -n "$n" ] && m=$(mode "$1") || return 1
  s=; [ "$n" -gt ${String(mostCopied)} ] || s=$(sum "$1")
  printf '%s %s %s' "$n" "\${s:--}" "$m"
}
if [ -f "$p" ]; then seen "$p" || exit 1; exit 23; fi
[ -d "$p" ] || { unseen "$p"; aside "$p"; exit 20; }
trap '' PIPE; trap 'exit 1' HUP TERM INT
${archives}swept "$a" 0
t=$a.$id; mkdir -m 700 -- "$t" || exit 1
trap 'rm -rf -- "$t"; flushed "\${t%/*}/"' EXIT
echo "$$" >"$t/by" || exit 1
(cd "$p" && COPYFILE_DISABLE=1 tar -cf - .) >"$t/archive" && f=$(facts "$t/archive") && printf '%s %s' "$f" "$t" || exit 1
trap - EXIT`;

// value: what a source of a machine is, read and never archived: a file, as its bytes; a folder, as the bytes and the
// number of what it holds, and how many of them are neither a file nor a folder. A folder past the number a copy may
// carry is not measured, its bytes said 0, and no file is read whole for its size. Nothing there ends 20, as for
// `packer`.
export const looker = `${placed}${unseen}${left}${aside}if [ -f "$p" ]; then n=$(wc -c <"$p") || exit 1; printf 'file %s 1 0' $n; exit 0; fi
[ -d "$p" ] || { unseen "$p"; aside "$p"; exit 20; }
cd "$p" || exit 1
n=$(find . ! -name . -print | wc -l | tr -d ' ')
o=$(find . ! -type f ! -type d -print | wc -l | tr -d ' ')
[ "$n" -gt "$2" ] && { printf 'folder 0 %s %s' "$n" "$o"; exit 0; }
s=$(find . -type f -exec sh -c 'for f do wc -c <"$f" || exit 1; done' sh {} +) || exit 1
printf 'folder %s %s %s' "$(printf '%s\\n' "$s" | awk '{ t += $1 } END { printf "%.0f", t }')" "$n" "$o"`;

// value: where a write would land and what is there, as `writer` reads them, and nothing written: `free`, `file` or
// `folder`, the bytes free on the disk there, `-` when none are told, then the path. What a cut copy keeps aside and
// the write will first put back is told as there. A file whose folder is not there ends 1, as its write would.
export const placer = `ended=$4
${placed}${unseen}${left}${returning}${roomy}now "$p"
if [ -d "$q" ]; then p=\${p%/}/$2; now "\${q%/}/$2"; fi
k=free
if [ -L "$q" ] || [ -f "$q" ]; then k=file; elif [ -d "$q" ]; then k=folder; elif [ -e "$q" ]; then k=file; fi
if [ "$3" = file ] && [ ! -d "$(dirname -- "$q")" ]; then unseen "$q"; echo "no folder $(dirname -- "$p")" >&2; exit 1; fi
case $p in "$HOME"/*) p=\${p#"$HOME"/} ;; esac
r=$(dirname -- "$q"); while [ ! -d "$r" ]; do r=$(dirname -- "$r"); done
r=$(room "$r")
printf '%s %s %s' "$k" "\${r:--}" "$p"`;

// value: one read of a machine's file, its part of 512 KiB by its number; a path that is no file ends 20.
export const reader = `${placed}[ -f "$p" ] || exit 20
exec dd if="$p" bs=524288 skip="$2" count=1 2>/dev/null`;

// value: what a machine's file is held to as it is read: its sum, made while its parts go, nothing when no program makes
// one, or what `packer` said of it, asked again once they went. A path that is no file ends 20.
export const prover = `${placed}${told}[ -f "$p" ] || exit 20
if [ "$2" = sum ]; then sum "$p"; else seen "$p"; fi`;

// value: `traded`, two names of one disk that trade what they hold in one step, by the call each system has for it, which
// no command of a shell reaches: it fails, with nothing changed, where there is no perl or the disk knows no such step.
const trading = `traded() {
  perl -e '
    my %calls = ("Linux x86_64" => [316, -100], "Linux aarch64" => [276, -100], "Darwin arm64" => [488, -2], "Darwin x86_64" => [488, -2]);
    my ($system, $one, $other) = @ARGV;
    my $call = $calls{$system};
    exit 1 if !$call || length(pack("p", "")) != 8;
    exit(syscall($call->[0], $call->[1], $one, $call->[1], $other, 2) == 0 ? 0 : 1);
  ' "$(uname -s) $(uname -m)" "$1" "$2" 2>/dev/null
}
`;

// value: `summed`, the sum of a file in `s`, nothing when no program makes one, the program run beside the script, its
// number in `k`, so the script asked to stop ends it and stops at once.
const summing = `summed() {
  s=
  for b in sha256sum 'shasum -a 256'; do
    $b <"$1" >"$t/sum" 2>/dev/null & k=$!
    wait "$k"; k=
    s=$(cut -c 1-64 "$t/sum")
    [ -z "$s" ] || return 0
  done
}
`;

// value: one write of a machine's file or folder from its input, its bytes then the 64 letters of their sum. A path that
// is a folder, or a link to one, which is followed under keep and replace alike, is the folder it lands in, under the
// name it was read by. It prints where it landed, by its path from the user's home when it is below it.
//
// invariant: a disk with no room for what comes, a folder counted twice since it is unpacked beside its archive, ends 22
// before a byte of it is read, the bytes wanted and the bytes free said before where it would land.
// invariant: what came lands whole in a folder of its own beside the name first, and is held there to the size it was
// said to have and to the sum that comes after it, so one cut short, altered or given up never takes the name, nor
// touches what has it. With keep, anything at the name, a link included, ends 21 and is never touched: what came takes the name by a step that replaces
// nothing, under a name of its own, so one that lands in a folder made there in between is seen and taken away. With
// replace, a file over a file is one rename and keeps the bits of the one there. Anything else there trades places with
// what came in one step, so the name always holds one of the two, whole; where the system has no such step, it is
// renamed aside, what came renamed in, and only then is it taken away, put back when the second rename fails, and by
// the next copy when the machine stopped between the two. A folder there with something mounted in it is never taken
// away, and what could not be put back is kept and said. What came is on the disk before it takes a name.
// invariant: what an earlier copy left there, or beside the nearest folder above that is there, is swept before anything
// else, so a folder a cut copy had aside is back before what it holds is written, and what this one lays goes with it however
// it ends; a reader gone (PIPE) never ends it on its way. It stops when it is asked to until what came is on the disk; from
// there, where names move, it goes to its end. What it took away is off the disk before it answers.
export const writer = `id=$7; ended=$8; others=$9
${placed}${unseen}${told}${sweeping}${trading}${roomy}${summing}
trap '' PIPE; trap 'exit 1' HUP TERM INT
f=$(dirname -- "$p")
while [ ! -d "$f" ]; do f=$(dirname -- "$f"); done
swept "\${f%/}/.spwn-copy" 0
[ -d "$p" ] && p=\${p%/}/$2
d=$(dirname -- "$p")
[ "$d" = "$f" ] || swept "\${d%/}/.spwn-copy" 0
said() { case $p in "$HOME"/*) printf %s "\${p#"$HOME"/}" ;; *) printf %s "$p" ;; esac; }
there() { any "$p"; }
if [ "$3" = keep ] && there; then said; exit 21; fi
w=$5; [ "$4" = file ] || w=$(($5 * 2))
r=$f; [ ! -d "$d" ] || r=$d; r=$(room "$r")
[ -z "$r" ] || [ "$w" -lt "$r" ] || { printf '%s %s ' "$w" "$r"; said; exit ${String(crowded)}; }
if [ "$4" = folder ]; then mkdir -p -- "$d" || exit 1; fi
[ -d "$d" ] || { unseen "$p"; echo "no folder $d" >&2; exit 1; }
t=\${d%/}/.spwn-copy.$id; mkdir -m 700 -- "$t" || exit 1
k=; trap '[ -z "$k" ] || kill "$k" 2>/dev/null; away "$t" || noted "this copy left $t, which could not be removed: remove it"; flushed "$d"' EXIT
echo "$$" >"$t/by" || exit 1
cat >"$t/came" || exit 1
n=$(size "$t/came")
[ "$n" -ge "$5" ] || { echo "only $n of $5 bytes came, and nothing was written" >&2; exit 1; }
altered() { echo "the bytes that came are not the ones sent, and nothing was written" >&2; exit 1; }
[ "$n" = $(($5 + 64)) ] || altered
e=$(tail -c 64 "$t/came")
dd if=/dev/null of="$t/came" bs=1 seek="$5" 2>/dev/null && [ "$(size "$t/came")" = "$5" ] || exit 1
summed "$t/came"
[ -z "$s" ] || [ "$s" = "$e" ] || altered
if [ "$4" = folder ]; then
  mkdir -- "$t/new" && tar -xf "$t/came" -C "$t/new" && chmod "$6" "$t/new" || exit 1
else
  m=$6
  if [ -f "$p" ] && [ ! -L "$p" ]; then m=$(mode "$p") || exit 1; fi
  mv -- "$t/came" "$t/new" && chmod "$m" "$t/new" || exit 1
fi
sync -f "$t" 2>/dev/null || sync
[ -n "$s" ] || noted '${unsummed}'
trap '' HUP TERM INT
if [ "$3" = keep ]; then
  o=\${t##*/}
  mv -- "$t/new" "$t/$o" || exit 1
  if [ "$4" = folder ] || ! ln -- "$t/$o" "$p" 2>/dev/null; then
    if there; then said; exit 21; fi
    mv -n -- "$t/$o" "$p"
    if [ -e "$t/$o" ]; then there || exit 1; said; exit 21; fi
  fi
  if [ ! -L "$p" ] && [ -e "$p/$o" ]; then removed "$p/$o"; said; exit 21; fi
  said; exit 0
fi
if [ "$4" = file ] && [ -f "$p" ] && [ ! -L "$p" ]; then
  mv -f -- "$t/new" "$p" || exit 1
elif there; then
  free() { [ -L "$1" ] || [ ! -d "$1" ] || mounted "$1"; }
  in="something is mounted in $p, or what is mounted there could not be read: unmount it, then copy again"
  kept() { trap - EXIT; echo "what was at $p is now $t/old" >&2; }
  back() { { ! there && mv -- "$t/old" "$p"; } || kept; exit 1; }
  free "$p" || { echo "$in" >&2; exit 1; }
  if traded "$t/new" "$p"; then
    free "$t/new" || { echo "$in" >&2; traded "$t/new" "$p" || { mv -- "$t/new" "$t/old"; kept; }; exit 1; }
  else
    printf %s "\${p##*/}" >"$t/name" && mv -- "$p" "$t/old" || exit 1
    mv -- "$t/new" "$p" || back
    free "$t/old" || { echo "$in" >&2; mv -- "$p" "$t/new"; back; }
    mv -- "$t/old" "$t/gone"
  fi
else
  mv -- "$t/new" "$p" || exit 1
fi
said`;
