import { mounts } from '../../../../kernel/step/mounts.ts';
import { placed } from './placed.ts';

// value: the mark of a line of a script's errors that is told to the person as it is, whether the copy went or not.
export const mark = 'spwn-note: ';

// value: what a copy may leave in a machine when it is cut by what no program can answer, a kill or a power cut. Beside
// the name it lands at, a folder `.spwn-copy.<id>`, the id the one the engine recorded for that copy before it laid
// anything. It holds `by`, the number of the process that laid it, `came`, `new`, and, only where the system cannot
// trade two names in one step, `old`, what was at `name` while `new` had not taken it yet. `flushed` puts on the disk
// what the folder `$1` holds and holds no more: a removal said done before that comes back when the machine loses its
// power, of a copy nobody remembers by then. `live` ends well while that
// process still runs that copy; `stranded` when a folder holds such an `old`, its name then in `n`.
export const left = `noted() { printf '${mark}%s\\n' "$1" >&2; }
flushed() { sync -f "$1" 2>/dev/null || sync; }
any() { [ -e "$1" ] || [ -L "$1" ]; }
away() {
  removed "$1" 2>/dev/null || ! any "$1" || { sleep 1; removed "$1" 2>/dev/null || ! any "$1"; }
}
line() { { tr '\\0' ' ' <"/proc/$1/cmdline" || ps -ww -o command= -p "$1"; } 2>/dev/null; }
live() {
  w=$(cat "$1/by" 2>/dev/null) || return 1
  case $w in ''|*[!0-9]*|"$$") return 1 ;; esac
  line "$w" | grep -q -- "\${1##*spwn-copy.}"
}
stranded() {
  n=
  [ -d "$1" ] && [ ! -L "$1" ] && any "$1/new" && any "$1/old" && [ -f "$1/name" ] || return 1
  n=$(cat "$1/name" 2>/dev/null && echo x) && n=\${n%x}
  case $n in ''|.|..|*/*) return 1 ;; esac
}
`;

// value: `now`, where what the path `$1` names is, then in `q`: the path itself, or what a copy of this machine that
// ended (`ended`) keeps of it aside, or of a folder above it, which the next copy there puts back first.
export const returning = `now() {
  q=\${1%/}; u=
  while [ -n "$q" ] && ! any "$q"; do
    f=$(dirname -- "$q")
    for w in $ended; do
      o=\${f%/}/.spwn-copy.$w
      if stranded "$o" && [ "$n" = "\${q##*/}" ] && ! live "$o"; then q=$o/old$u; return; fi
    done
    [ "$f" != "$q" ] || break
    u=/\${q##*/}$u; q=$f
  done
  q=$1
}
`;

// value: `aside`, said of the path `$1` nothing is at: where a copy keeps what was there, or at a folder above it.
export const aside = `aside() {
  q=\${1%/}
  while [ -n "$q" ] && ! any "$q"; do
    f=$(dirname -- "$q")
    for o in "\${f%/}"/.spwn-copy.*; do
      if stranded "$o" && [ "$n" = "\${q##*/}" ]; then
        noted "a copy that was cut, or is still at work, keeps what was at $q in $o/old"
      fi
    done
    [ "$f" != "$q" ] || return 0
    q=$f
  done
}
`;

// value: `swept`, what cut copies left at the paths that start by `$1`, waiting up to `$2` seconds for one still at
// work, which is asked to stop. It takes the ones this engine recorded for this machine and knows to have ended
// (`ended`), and no other: one at work in this engine, its id starting as this copy's (`id`), is passed over, and any
// other, of another engine or of another machine that shares the folder (`others`), is left and said by its path.
//
// invariant: an `old` is never taken away: it goes back to its name when nothing has it, and is said by its path when it
// cannot. Anything else a copy that ended left goes, or is said by its path: a removal that failed is
// told only of what is still there, looked at twice: the copy asked to stop takes away the same folder (`away`). A link is never followed.
export const sweeping = `${left}${mounts}
swept() {
  z=
  for o in "$1".*; do
    any "$o" && [ ! -L "$o" ] || continue
    case " $ended " in *" \${o##*spwn-copy.} "*) ;; *) [ "$2" != 0 ] || strange "$o"; continue ;; esac
    i=0
    while live "$o"; do
      if [ "$i" -ge "$2" ]; then noted "a copy is still at work in $o"; continue 2; fi
      [ "$i" != 0 ] || kill "$w" 2>/dev/null
      sleep 1; i=$((i + 1))
    done
    if stranded "$o" && ! any "\${1%/*}/$n" && mv -- "$o/old" "\${1%/*}/$n"; then
      z=1
      noted "an earlier copy was cut as it replaced \${1%/*}/$n, and what was there is back"
    fi
    if any "$o/old"; then
      noted "an earlier copy was cut and left what it was replacing at $o/old: move it where you want it, or remove it"
    elif away "$o"; then
      z=1
    else
      noted "an earlier copy left $o, which could not be removed: remove it"
    fi
  done
  [ -z "$z" ] || flushed "\${1%/*}/"
}
strange() {
  case " $others " in
    *" \${1##*spwn-copy.} "*) ;;
    *) case \${1##*spwn-copy.} in "\${id%????????????}"????????????) return 0 ;; esac ;;
  esac
  if stranded "$1"; then n=", with what was at \${1%/*}/$n in $1/old"; else n=; fi
  noted "$1 is of a copy Spwn does not know to have ended here: it is left$n; remove it once no copy is at work there"
}
`;

// value: the archive of a folder read, `$1`, taken away for good.
export const remover = `${left}rm -rf -- "$1" && flushed "\${1%/*}/"`;

// value: how the folders that hold the archives of folders read are named, before the id of each copy.
export const archives = `a=\${TMPDIR:-/tmp}; a=\${a%/}/spwn-copy
`;

// value: which of the copies handed still have something in the machine, read alone: each by its id, then `-` for the
// archive of a folder read, `@` and the path it was to land at, or `?` when nobody wrote its place down, which is then
// looked for in the home and the temporary folder. The paths found are printed, or the ids, then `end` once all is read.
export const seeker = `any() { [ -e "$1" ] || [ -L "$1" ]; }
at() {
${placed}}
${archives}all=
while [ "$#" -gt 1 ]; do
  id=$1; way=$2; shift 2
  case $way in
    -) ! any "$a.$id" || echo "$id" ;;
    @*)
      at "\${way#@}"; f=$(dirname -- "$p")
      if any "\${f%/}/.spwn-copy.$id" || any "\${p%/}/.spwn-copy.$id"; then echo "$id"; fi ;;
    *) all=1 ;;
  esac
done
[ -z "$all" ] || find "$HOME/" "\${a%/*}/" -name '*spwn-copy.*' -prune -print 2>/dev/null
echo end`;

// value: what a copy cut left, taken away as soon as it was cut, by its id alone: the archive made of a folder read,
// or, when it is handed the path a copy was to land at, what stands beside it.
export const sweeper = `id=$1; ended=$1; others=
${sweeping}if [ "$#" -lt 2 ]; then ${archives}swept "$a" 4; exit 0; fi
shift
${placed}f=$(dirname -- "$p"); swept "\${f%/}/.spwn-copy" 4
[ ! -d "$p" ] || swept "\${p%/}/.spwn-copy" 4
exit 0`;
