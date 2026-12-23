import { mounts } from '../../../../kernel/step/mounts.ts';
import { badPath } from '../../contract/modes.ts';
import { unshared } from './machine.ts';
import { identified } from './name.ts';
import { clean, isAbsolute } from './paths.ts';

// value: the most bytes the files a copy carries may hold, the most files and folders a folder copied may hold, and
// the bytes one read of a machine's file answers at most.
export const mostCopied = 256 * 1024 * 1024;
export const mostEntries = 10_000;
export const chunk = 512 * 1024;

// value: the statuses the scripts end with when the path is not there to read, when one is there to keep, and when
// the path read is a file, which is read as it is.
export const noFile = 20;
export const taken = 21;
export const aFile = 23;

// value: why a path of a machine is refused when the script found nothing at it.
export const nothingThere = 'nothing is there';

// value: one end of a copy, as it is written: a machine and a path in it, or a path of this Mac.
export type End = { readonly mac: string } | { readonly machine: string; readonly path: string };

// invariant: an end is a machine's when it holds a colon and no slash before its first one, as the oracle reads it
// (`copy.go:97`): its machine is then named by its id alone, never its name, so `Dev:.` is a bad name.
// Every other end is a path of this Mac.
export function ended(raw: string): End {
    const colon = raw.indexOf(':');
    if (colon === -1 || raw.slice(0, colon).includes('/')) {
        return { mac: raw };
    }
    return { machine: identified(raw.slice(0, colon)), path: raw.slice(colon + 1) };
}

// invariant: a path of a machine holds something, no NUL, climbs by no `..` and is no address of a URL (`//`), so
// `build:../x` is a bad path; it is then handed to the scripts with `~` and a path below it written from the user's
// home, which a path that is not absolute is read from.
export function homed(raw: string, at: string): string {
    if (at === '' || at.includes('\0') || at.startsWith('//') || at.split('/').includes('..')) {
        throw badPath.of(
            `${raw}: a path of a machine holds no \`..\`, opens with no \`//\` and is not empty`,
        );
    }
    if (at === '~') {
        return '.';
    }
    if (at.startsWith('~/')) {
        return at.slice(2) === '' ? '.' : at.slice(2);
    }
    return at;
}

// value: where a machine's file landed, as a script prints it: by `~/` and its path from the user's home when it is
// not absolute.
export function landed(machine: string, said: string): string {
    const at = said.trim();
    return `${machine}:${isAbsolute(at) ? at : `~/${at}`}`;
}

// invariant: a path of this Mac a copy reaches, by its path from the home: below it, clean, never the home whole, and
// never under a folder whose name starts with a dot or Library at its top, in any case, where keys and the files of
// each Spwn live.
export function copied(below: string): boolean {
    if (
        below === '' ||
        clean(below) !== below ||
        isAbsolute(below) ||
        below === '.' ||
        below === '..' ||
        below.startsWith('../')
    ) {
        return false;
    }
    const first = below.split('/')[0] ?? '';
    return !first.startsWith('.') && first.toLowerCase() !== 'library';
}

// value: why a path of this Mac is refused, by its path from the home, empty when it is not below it; absent when a copy
// reaches it.
export function unreachable(below: string): string | undefined {
    if (copied(below)) {
        return undefined;
    }
    return below === ''
        ? 'a copy reaches a file or a folder below your home alone'
        : 'a copy never reaches Library nor a hidden file or folder of your home, where keys are kept';
}

// value: why a path of this Mac no word refuses is refused still: a folder of the home no machine shares stands there,
// when one of them is a link to a folder in sight.
export const keptApart = `one of the private folders of your home (${unshared.join(', ')}) really lies there, and a copy never reaches them`;

// value: the name a copy read is known by, the last word of its path; a name that is the home or the root whole names
// nothing a copy may read.
export function readName(machine: string, path: string, name: string): string {
    if (['.', '~', '/', '..'].includes(name)) {
        throw badPath.of(
            `${machine}:${path}: a copy names what it reads, never the home or the root whole`,
        );
    }
    return name;
}

// value: the path of a machine as the scripts read it: one that is not absolute from the user's home.
const placed = `p=$1
case $p in "."|"") p=$HOME ;; "./"*) p=$HOME/\${p#./} ;; /*) ;; *) p=$HOME/$p ;; esac
`;

// value: what a source of a machine is: a file ends 23 and is read as it is; a folder is archived whole into a file
// of its own, whose path is printed; nothing there ends 20.
export const packer = `${placed}[ -f "$p" ] && exit 23
[ -d "$p" ] || exit 20
t=$(mktemp) || exit 1
(cd "$p" && tar -cf - .) >"$t" || { rm -f "$t"; exit 1; }
printf %s "$t"`;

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
// followed under keep and replace alike, is the folder it lands in, under the name it was read by. With keep, anything
// at the name it lands at, a link included, ends 21 and is never touched: a folder lands in one it makes itself,
// which fails when anything took the name, and a file is made by the shell's own noclobber, closing the race. With
// replace, what came lands whole in a folder of its own beside the name first; then a file over a file is one rename,
// and anything else there is renamed aside, what came renamed in, and only then is the old one taken away, put back
// when the second rename fails. A folder there with something mounted in it is never taken away, and what could not be
// put back is kept and said. It prints where it landed, by its path from the user's home when it is below it.
export const writer = `${placed}${mounts}
[ -d "$p" ] && p=\${p%/}/$2
said() { case $p in "$HOME"/*) printf %s "\${p#"$HOME"/}" ;; *) printf %s "$p" ;; esac; }
there() { [ -e "$p" ] || [ -L "$p" ]; }
if [ "$3" = keep ] && there; then said; exit 21; fi
d=$(dirname -- "$p")
if [ "$4" = folder ]; then mkdir -p -- "$d" || exit 1; fi
if [ "$3" = keep ]; then
  if [ "$4" = folder ]; then
    mkdir -- "$p" 2>/dev/null || { said; exit 21; }
    tar -xf - -C "$p" || exit 1
  else
    set -C
    cat >"$p" || exit 1
  fi
  said; exit 0
fi
t=$(mktemp -d "$d/.spwn-copy.XXXXXX") || exit 1
trap 'rm -rf -- "$t"' EXIT
if [ "$4" = folder ]; then
  mkdir -- "$t/new" && tar -xf - -C "$t/new" || exit 1
else
  cat >"$t/new" || exit 1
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
