// value: how a look says a program holds something open in the folder, and how it says that it cannot tell.
const held = 'used by ';
const unsure = 'use not known';

// value: how a clearing that leaves a folder in use begins its answer, the whole path of the folder after it.
const leaving = 'left ';

// value: the programs that hide their open files from their own user, and that keep no cache: the ones a session runs
// under. Any other that hides them is one a look cannot tell of.
const quiet = '"(sd-pam)"|systemd|sshd|sshd-session|ssh-agent|fusermount|fusermount3';

// invariant: a look on Linux reads, for every program of the user, the files it holds open, the folder it works in and
// the files it has mapped. It answers that it cannot tell when it did not see this very shell, when a program of the
// user hides its files, when no link of one could be read, when a listing was not there or was cut (126 and over: another
// account's files alone end one lower), or when who the user is was not said, so what was not read is never taken for
// nothing.
const linux = [
    'whole() { [ "$1" -ge 126 ] || echo "whole $2"; }',
    '{ ls -l /proc/[0-9]*/fd; whole $? fd; ls -ld /proc/[0-9]*/cwd; whole $? cwd; grep -lF -- "$here/" /proc/[0-9]*/maps; whole $? maps; } 2>/dev/null | {',
    'seen=; read=; pid=; told=" "; shut=" "; open=" "',
    `says() { case "$told" in (*" $1 "*) ;; (*) told="$told$1 "; name=; { read -r name < "/proc/$1/comm"; } 2>/dev/null; echo "${held}$name";; esac; }`,
    'while IFS= read -r line; do case "$line" in',
    `("whole "*) read="$read\${line#whole } ";;`,
    `(/proc/*/fd:) pid=\${line#/proc/}; pid=\${pid%/fd:}; [ "$pid" != "$$" ] || seen=1;;`,
    `(/proc/*/maps) one=\${line#/proc/}; says "\${one%/maps}";;`,
    `(*"/cwd -> $here"|*"/cwd -> $here/"*) one=\${line%%/cwd -> *}; says "\${one##*/}";;`,
    '(*"/cwd -> "*) ;;',
    '(*" -> $here"|*" -> $here/"*) says "$pid"; open="$open$pid ";;',
    '(l*" -> "*) open="$open$pid ";;',
    '(l*) shut="$shut$pid ";;',
    'esac; done',
    '[ "$read" = "fd cwd maps " ] || seen=; me=$(id -u) && [ -n "$me" ] || seen=',
    `for one in /proc/[0-9]*; do pid=\${one#/proc/}`,
    'if [ -r "$one/fd" ]; then case "$shut" in (*" $pid "*) ;; (*) continue;; esac; case "$open" in (*" $pid "*) continue;; esac; fi',
    'state=; user=; { while read -r key a b rest; do case "$key" in (State:) state=$a;; (Uid:) user=$b; break;; esac; done < "$one/status"; } 2>/dev/null',
    '[ "$user" = "$me" ] && [ "$state" != Z ] || continue',
    `name=; { read -r name < "$one/comm"; } 2>/dev/null; case "$name" in (${quiet}) ;; (*) seen=;; esac`,
    'done',
    `[ -n "$seen" ] || echo "${unsure}"; }`,
].join('\n');

// invariant: a program caught as it starts or ends hides its files for a moment, so a look that cannot tell is made once
// more, whole, and the second one is what is believed.
const twice = [
    `once() {\n${linux}\n}`,
    `said=$(once); case "$said" in (*"${unsure}"*) sleep 1; said=$(once);; esac`,
    String.raw`[ -z "$said" ] || printf "%s\n" "$said"`,
].join('\n');

// invariant: `lsof` is ended by the alarm it is started under after twenty seconds. An answer cut there, one that did
// not end well and one that gives a program no file at all do not count; it writes a letter out of ASCII in its own
// way, so a folder named with one is not told.
// invariant: a disk of a Mac takes one folder by many spellings, and `lsof` writes the disk's own alone. So `lsof` first
// names the folder itself, held open for it by a shell, and that name is what is looked for; with none, it is not told.
const limited = `PATH=$PATH:/usr/bin:/usr/sbin perl -e 'alarm 20; exec @ARGV' lsof -nPw`;
const mac = [
    'told=; if [ -d "$here" ] || [ -f "$here" ]; then',
    `told=$( { sh -c '${limited.replaceAll("'", '"')} -a -p $$ -d 9 -F n; :' 9< "$here"; } 2> /dev/null); fi`,
    `case "$told" in (*'\nn/'*) here=/\${told#*'\nn/'};; (*) echo "${unsure}"; return;; esac`,
    `case "$here" in (*[!\\ -~]*|*\\\\*) echo "${unsure}";; (*)`,
    `{ ${limited} +c 0 -a -u "$(id -u)" -F pcn; echo "end $?"; } 2>/dev/null | {`,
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
'*) echo "${unsure}"; return;; esac; if [ -d /proc/self/fd ]; then\n${twice}\nelse\n${mac}\nfi; }`,
    'used=$(look)',
] as const;

// value: what tells that.
export const tell = String.raw`[ -z "$used" ] || printf "%s\n" "$used"`;

// invariant: with nobody there, a folder in use, or of which the look cannot tell, is left whole and said, ending well.
// The look is the last thing done before the folder is emptied.
export const leaveUsed = `[ -z "$used" ] || { printf "${leaving}%s\\n%s\\n" "$here" "$used"; exit 0; }`;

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
