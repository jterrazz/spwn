import { mounts } from '../../../../kernel/step/mounts.ts';
import { placed } from './placed.ts';

// value: the mark of a line of a script's errors that is told to the person as it is, whether the copy went or not.
export const mark = 'spwn-note: ';

// value: what a copy may leave in a machine when it is cut by what no program can answer, a kill or a power cut. Beside
// the name it lands at, a folder `.spwn-copy.<host>.<process>.<letters>`: a folder two machines share is thus never
// swept by one for the other, and one whose process still runs is left to it. It holds `came`, `new`, and, only where
// the system cannot trade two names in one step, `old`, what was at `name` while `new` had not taken it yet.
// `stranded` ends well when a folder holds such an `old`, its name then in `n`; `was` looks for the one a copy will put
// back at the name `$2` of the folder `$1`, then in `r`.
export const left = `h=$(uname -n | tr -cd 'A-Za-z0-9-' | cut -c 1-40)
noted() { printf '${mark}%s\\n' "$1" >&2; }
any() { [ -e "$1" ] || [ -L "$1" ]; }
line() { { tr '\\0' ' ' <"/proc/$1/cmdline" || ps -ww -o command= -p "$1"; } 2>/dev/null; }
live() {
  w=\${1##*/.spwn-copy."$h".}; w=\${w%%.*}
  case $w in ''|*[!0-9]*|"$$") return 1 ;; esac
  line "$w" | grep -q spwn-copy
}
stranded() {
  n=
  [ -d "$1" ] && [ ! -L "$1" ] && any "$1/new" && any "$1/old" && [ -f "$1/name" ] || return 1
  n=$(cat "$1/name" && echo x) && n=\${n%x}
  case $n in ''|.|..|*/*) return 1 ;; esac
}
was() {
  for o in "\${1%/}"/.spwn-copy."$h".*; do
    if ! live "$o" && stranded "$o" && [ "$n" = "$2" ]; then r=$o/old; return 0; fi
  done
  return 1
}
`;

// value: `swept`, what cut copies left right under the folder `$1`, waiting up to `$2` seconds for one still at work,
// which is asked to stop when it is of the engine that sweeps (`who`): a copy cut once its bytes were all sent runs on.
//
// invariant: an `old` is never taken away: it goes back to its name when nothing has it, and is said by its path when it
// cannot. Anything else a cut copy left goes, or is said by its path. A link is never followed.
export const sweeping = `${left}${mounts}
swept() {
  for o in "\${1%/}"/.spwn-copy."$h".*; do
    i=0
    while live "$o"; do
      if [ "$i" -ge "$2" ]; then [ "$2" = 0 ] || noted "a copy is still at work in $o"; continue 2; fi
      [ "$i" != 0 ] || ! line "$w" | grep -q -- "$who" || kill "$w" 2>/dev/null
      sleep 1; i=$((i + 1))
    done
    [ -d "$o" ] && [ ! -L "$o" ] || continue
    if stranded "$o" && ! any "\${1%/}/$n" && mv -- "$o/old" "\${1%/}/$n"; then
      noted "an earlier copy was cut as it replaced \${1%/}/$n, and what was there is back"
    fi
    if any "$o/old"; then
      noted "an earlier copy was cut and left what it was replacing at $o/old: move it where you want it, or remove it"
    elif ! removed "$o" 2>/dev/null; then
      noted "an earlier copy left $o, which could not be removed: remove it"
    fi
  done
}
`;

// value: `a`, how the archives of folders read are named, by the engine that asks (`who`), and what goes of the ones cut
// copies left: this engine's at once, since it reads a machine for one copy at a time, and another's, which may be read
// still, once an hour old.
export const archives = `a=\${TMPDIR:-/tmp}; a=\${a%/}
find "$a/" -maxdepth 1 -type f -name 'spwn-copy.*' -mmin +60 -exec rm -f -- {} + 2>/dev/null
a=$a/spwn-copy.$who
rm -f -- "$a".?????? 2>/dev/null
`;

// value: what a copy cut left, taken away as soon as it was cut: the archive this engine made of a folder read, or, when
// it is handed the path a copy was to land at, what stands beside it.
export const sweeper = `who=$1
if [ "$#" -lt 2 ]; then ${archives}exit 0; fi
shift
${placed}${sweeping}swept "$(dirname -- "$p")" 4
[ ! -d "$p" ] || swept "$p" 4
exit 0`;
