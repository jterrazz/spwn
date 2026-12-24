import { mounts } from '../../../../kernel/step/mounts.ts';
import { mostCopied } from './copy.ts';

// value: the path of a machine as the scripts read it: one that is not absolute from the user's home.
const placed = `p=$1
case $p in "."|"") p=$HOME ;; "./"*) p=$HOME/\${p#./} ;; /*) ;; *) p=$HOME/$p ;; esac
`;

// value: what a script says of a file: its size, its sum by the program the machine has, a Linux's or a Mac's, and its
// bits of permission. A machine with neither program says no sum, and the size alone is then compared.
const told = `size() { wc -c <"$1" | tr -d ' '; }
sum() { { sha256sum <"$1" || shasum -a 256 <"$1"; } 2>/dev/null | cut -c 1-64; }
mode() { m=$(stat -L -c %a -- "$1" 2>/dev/null || stat -L -f %Lp -- "$1") && printf '000%s' "$m" | tail -c 3; }
`;

// value: what a source of a machine is, with its size, its sum and its bits: a file ends 23 and is read as it is; a
// folder is archived whole into a file of its own, whose facts and path are printed; nothing there ends 20. A file past
// the bytes a copy may carry is not summed, its sum said `-` as one no program could make. A Mac's tar is asked for the
// files alone, never for the ones it makes up to hold their marks.
export const packer = `${placed}${told}facts() {
  n=$(size "$1") && [ -n "$n" ] && m=$(mode "$1") || return 1
  s=; [ "$n" -gt ${String(mostCopied)} ] || s=$(sum "$1")
  printf '%s %s %s' "$n" "\${s:--}" "$m"
}
if [ -f "$p" ]; then facts "$p" || exit 1; exit 23; fi
[ -d "$p" ] || exit 20
t=$(mktemp) || exit 1
(cd "$p" && COPYFILE_DISABLE=1 tar -cf - .) >"$t" && facts "$t" || { rm -f "$t"; exit 1; }
printf ' %s' "$t"`;

// value: what a source of a machine is, read and never archived: a file, as its bytes; a folder, as the bytes and the
// number of what it holds, and how many of them are neither a file nor a folder. A folder past the number a copy may
// carry is not measured, its bytes said 0, and no file is read whole for its size. Nothing there ends 20.
export const looker = `${placed}if [ -f "$p" ]; then n=$(wc -c <"$p") || exit 1; printf 'file %s 1 0' $n; exit 0; fi
[ -d "$p" ] || exit 20
cd "$p" || exit 1
n=$(find . ! -name . -print | wc -l | tr -d ' ')
o=$(find . ! -type f ! -type d -print | wc -l | tr -d ' ')
[ "$n" -gt "$2" ] && { printf 'folder 0 %s %s' "$n" "$o"; exit 0; }
s=$(find . -type f -exec sh -c 'for f do wc -c <"$f" || exit 1; done' sh {} +) || exit 1
printf 'folder %s %s %s' "$(printf '%s\\n' "$s" | awk '{ t += $1 } END { printf "%.0f", t }')" "$n" "$o"`;

// value: where a write would land and what is there, as `writer` reads them, and nothing written: `free`, `file` or
// `folder`, then the path. A file whose folder is not there ends 1, as its write would.
export const placer = `${placed}[ -d "$p" ] && p=\${p%/}/$2
k=free
if [ -L "$p" ] || [ -f "$p" ]; then k=file; elif [ -d "$p" ]; then k=folder; elif [ -e "$p" ]; then k=file; fi
if [ "$3" = file ] && [ ! -d "$(dirname -- "$p")" ]; then echo "no folder $(dirname -- "$p")" >&2; exit 1; fi
case $p in "$HOME"/*) p=\${p#"$HOME"/} ;; esac
printf '%s %s' "$k" "$p"`;

// value: one read of a machine's file, its part of 512 KiB by its number; a path that is no file ends 20.
export const reader = `${placed}[ -f "$p" ] || exit 20
exec dd if="$p" bs=524288 skip="$2" count=1 2>/dev/null`;

// value: one write of a machine's file or folder from its input. A path that is a folder, or a link to one, which is
// followed under keep and replace alike, is the folder it lands in, under the name it was read by. It prints where it
// landed, by its path from the user's home when it is below it.
//
// invariant: what came lands whole in a folder of its own beside the name first, and is held there to the size and the
// sum it was sent with, so one cut short or altered never takes the name, nor touches what has it. With keep, anything
// at the name, a link included, ends 21 and is never touched: what came takes the name by a step that replaces
// nothing, under a name of its own, so one that lands in a folder made there in between is seen and taken away. With
// replace, a file over a file is one rename and keeps the bits of the one there, and anything else there is renamed
// aside, what came renamed in, and only then is the old one taken away, put back when the second rename fails. A
// folder there with something mounted in it is never taken away, and what could not be put back is kept and said.
export const writer = `${placed}${told}${mounts}
[ -d "$p" ] && p=\${p%/}/$2
said() { case $p in "$HOME"/*) printf %s "\${p#"$HOME"/}" ;; *) printf %s "$p" ;; esac; }
there() { [ -e "$p" ] || [ -L "$p" ]; }
if [ "$3" = keep ] && there; then said; exit 21; fi
d=$(dirname -- "$p")
if [ "$4" = folder ]; then mkdir -p -- "$d" || exit 1; fi
t=$(mktemp -d "$d/.spwn-copy.XXXXXX") || exit 1
trap 'removed "$t"' EXIT
cat >"$t/came" || exit 1
n=$(size "$t/came")
[ "$n" = "$5" ] || { echo "only $n of $5 bytes came, and nothing was written" >&2; exit 1; }
s=$(sum "$t/came")
[ "$6" = - ] || [ -z "$s" ] || [ "$s" = "$6" ] || { echo "the bytes that came are not the ones sent, and nothing was written" >&2; exit 1; }
if [ "$4" = folder ]; then
  mkdir -- "$t/new" && tar -xf "$t/came" -C "$t/new" || exit 1
else
  m=$7
  if [ -f "$p" ] && [ ! -L "$p" ]; then m=$(mode "$p") || exit 1; fi
  mv -- "$t/came" "$t/new" && chmod "$m" "$t/new" || exit 1
fi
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
  free "$p" || { echo "$in" >&2; exit 1; }
  back() { { ! there && mv -- "$t/old" "$p"; } || { trap - EXIT; echo "what was at $p is now $t/old" >&2; }; exit 1; }
  mv -- "$p" "$t/old" || exit 1
  mv -- "$t/new" "$p" || back
  free "$t/old" || { echo "$in" >&2; mv -- "$p" "$t/new"; back; }
else
  mv -- "$t/new" "$p" || exit 1
fi
said`;
