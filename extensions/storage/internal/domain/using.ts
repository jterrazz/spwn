// value: how a look says a program holds something open in the folder, and how it says that it cannot tell.
const held = 'used by ';
const unsure = 'use not known';

// value: how a clearing that leaves a folder in use begins its answer, the whole path of the folder after it.
const leaving = 'left ';

// value: the programs that hide their open files from their own user, and that keep no cache: the ones a session runs
// under. Any other that hides them is one a look cannot tell of.
const quiet = '"(sd-pam)"|sshd|sshd-session|ssh-agent|fusermount|fusermount3';

// invariant: a look on Linux reads, for every program of the user, the files it holds open, the folder it works in and
// the files it has mapped. It answers that it cannot tell when it did not see this very shell, when a program of the
// user hides its files, or when no link of one could be read, so what was not read is never taken for nothing.
const linux = [
    '{ ls -l /proc/[0-9]*/fd; ls -ld /proc/[0-9]*/cwd; grep -lF -- "$here/" /proc/[0-9]*/maps; } 2>/dev/null | {',
    'seen=; pid=; told=" "; shut=" "; open=" "',
    `says() { case "$told" in (*" $1 "*) ;; (*) told="$told$1 "; name=; { read -r name < "/proc/$1/comm"; } 2>/dev/null; echo "${held}$name";; esac; }`,
    'while IFS= read -r line; do case "$line" in',
    `(/proc/*/fd:) pid=\${line#/proc/}; pid=\${pid%/fd:}; [ "$pid" != "$$" ] || seen=1;;`,
    `(/proc/*/maps) one=\${line#/proc/}; says "\${one%/maps}";;`,
    `(*"/cwd -> $here"|*"/cwd -> $here/"*) one=\${line%%/cwd -> *}; says "\${one##*/}";;`,
    '(*"/cwd -> "*) ;;',
    '(*" -> $here"|*" -> $here/"*) says "$pid"; open="$open$pid ";;',
    '(l*" -> "*) open="$open$pid ";;',
    '(l*) shut="$shut$pid ";;',
    'esac; done',
    'me=$(id -u); command -v grep >/dev/null || seen=',
    `for one in /proc/[0-9]*; do pid=\${one#/proc/}`,
    'if [ -r "$one/fd" ]; then case "$shut" in (*" $pid "*) ;; (*) continue;; esac; case "$open" in (*" $pid "*) continue;; esac; fi',
    'state=; user=; { while read -r key a b rest; do case "$key" in (State:) state=$a;; (Uid:) user=$b; break;; esac; done < "$one/status"; } 2>/dev/null',
    '[ "$user" = "$me" ] && [ "$state" != Z ] || continue',
    `name=; { read -r name < "$one/comm"; } 2>/dev/null; case "$name" in (${quiet}) ;; (*) seen=;; esac`,
    'done',
    `[ -n "$seen" ] || echo "${unsure}"; }`,
].join('\n');

// invariant: `lsof` is ended by the alarm it is started under after twenty seconds. An answer cut there, one that did
// not end well and one that gives a program no file at all do not count; it writes a letter out of ASCII in its own
// way, so a folder named with one is not told.
const mac = [
    `case "$here" in (*[!\\ -~]*|*\\\\*) echo "${unsure}";; (*)`,
    `{ PATH=$PATH:/usr/bin:/usr/sbin perl -e 'alarm 20; exec @ARGV' lsof -nPw +c 0 -a -u "$(id -u)" -F pcn; echo "end $?"; } 2>/dev/null | {`,
    'seen=; ended=; last=; files=1; blind=; while IFS= read -r line; do case "$line" in',
    `(p*) [ -n "$files" ] || blind=1; files=; pid=\${line#p}; [ "$pid" != "$$" ] || seen=1;;`,
    `(c*) name=\${line#c};;`,
    `(n"$here"|n"$here"/*) files=1; if [ "$pid" != "$last" ]; then last=$pid; echo "${held}$name"; fi;;`,
    '(n*) files=1;;',
    '("end 0") ended=1;;',
    `esac; done; [ -n "$seen" ] && [ -n "$ended" ] && [ -n "$files" ] && [ -z "$blind" ] || echo "${unsure}"; };; esac`,
].join('\n');

// value: what looks, in a shell where `here` is the whole path of the folder, whether a program of the user uses it. A
// path with a line break is not told, since what is read says one path a line.
export const look = [
    `look() { case "$here" in (*'
'*) echo "${unsure}"; return;; esac; if [ -d /proc/self/fd ]; then\n${linux}\nelse\n${mac}\nfi; }`,
    'used=$(look)',
] as const;

// value: what tells that.
export const tell = String.raw`[ -z "$used" ] || printf "%s\n" "$used"`;

// value: what leaves the folder whole when it is used, ending well.
const leave = `left() { printf "${leaving}%s\\n%s\\n" "$1" "$used"; exit 0; }`;

// invariant: what empties a folder with nobody there. A folder in use is left before anything moves. One that is not is
// first given another name beside its own, in one step of the disk, and looked at again under it: a program that opens
// the folder from then on makes a new one, and one that came in just before is seen, and the folder takes its name back.
// Nothing is removed until that second look saw nobody. When a program made a new folder meanwhile, both are kept, and
// where the first stands is said.
export const emptyUnused = [
    leave,
    '[ -z "$used" ] || left "$here"',
    `aside=".spwn-emptying-$$-\${at#.}"`,
    '[ ! -e "$aside" ] && [ ! -L "$aside" ] || exit 1',
    `back() { [ ! -e "$at" ] && [ ! -L "$at" ] && mv -- "$aside" "$at" && return; echo "a program used it meanwhile, so its files are whole in \${here%/*}/$aside" >&2; exit 7; }`,
    `trap 'back; exit 1' HUP INT TERM`,
    'mv -- "$at" "$aside" || exit 1',
    `whole=$here; here="\${here%/*}/$aside"; used=$(look); here=$whole`,
    '[ -z "$used" ] || { back; left "$here"; }',
    'trap - HUP INT TERM',
    'find "$aside" -xdev -delete',
    '[ ! -e "$aside" ]',
] as const;

// value: what a look answered: the programs by name, each once, and whether it could tell.
export type Use = { readonly names: readonly string[]; readonly known: boolean };

// invariant: the name of a program is its own to choose, so what is not a plain letter of a name is dropped from it.
function named(line: string): string {
    const name = line
        .slice(held.length)
        .replaceAll(/[^\w .+()-]/gu, '')
        .trim()
        .slice(0, 40);
    return name === '' ? 'a program' : name;
}

export function useOf(output: string): Use {
    const lines = output.split('\n');
    return {
        known: !lines.includes(unsure),
        names: [...new Set(lines.filter((line) => line.startsWith(held)).map(named))],
    };
}

// value: who uses a folder, in words, or that it is not known; nothing when no program does.
export function usedBy({ known, names }: Use, folder: string): string {
    if (names.length > 0) {
        const few = names.length > 3 ? [...names.slice(0, 3), 'others'] : names;
        const last = few.at(-1) ?? '';
        return few.length === 1
            ? `${last} is using ${folder}`
            : `${few.slice(0, -1).join(', ')} and ${last} are using ${folder}`;
    }
    return known ? '' : `Spwn cannot tell whether a program is using ${folder}`;
}

// value: what a step of a Machinefile says it left, from its answer; none when it left nothing.
export function leftWhole(output: string): string | undefined {
    const [first = '', ...rest] = output.split('\n');
    if (!first.startsWith(`${leaving}/`)) {
        return undefined;
    }
    const folder = first.slice(leaving.length);
    return `${usedBy(useOf(rest.join('\n')), folder)}, so it was left whole`;
}
