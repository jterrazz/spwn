// value: how a look says a program holds something open in the folder, and how it says that it cannot tell.
const held = 'used by ';
const unsure = 'use not known';

// value: how a clearing that leaves a folder in use begins its answer, the whole path of the folder after it.
const leaving = 'left ';

// invariant: each look reads the open files of every program the user may see once, whatever the folder holds, and
// counts only when it saw this very shell among them, so a system that shows nothing is never read as nothing open.
const linux =
    'ls -l /proc/[0-9]*/fd 2>/dev/null | { seen=; last=; while IFS= read -r line; do case "$line" in ' +
    `(/proc/*/fd:) pid=\${line#/proc/}; pid=\${pid%/fd:}; [ "$pid" != "$$" ] || seen=1;; ` +
    '(*" -> $here"|*" -> $here/"*) if [ "$pid" != "$last" ]; then last=$pid; name=; { read -r name < "/proc/$pid/comm"; } 2>/dev/null; ' +
    `echo "${held}$name"; fi;; esac; done; [ -n "$seen" ] || echo "${unsure}"; }`;

// invariant: `lsof` is ended by the alarm it is started under after twenty seconds, and an answer cut there does not
// count; it writes a letter out of ASCII in its own way, so a folder named with one is not told.
const mac =
    `case "$here" in (*[!\\ -~]*|*\\\\*) echo "${unsure}";; (*) { PATH=$PATH:/usr/bin:/usr/sbin perl -e 'alarm 20; exec @ARGV' ` +
    'lsof -nPw +c 0 -a -u "$(id -u)" -F pcn; echo "end $?"; } 2>/dev/null | { seen=; ended=; last=; while IFS= read -r line; do case "$line" in ' +
    `(p*) pid=\${line#p}; [ "$pid" != "$$" ] || seen=1;; (c*) name=\${line#c};; ` +
    `(n"$here"|n"$here"/*) if [ "$pid" != "$last" ]; then last=$pid; echo "${held}$name"; fi;; ` +
    `("end 0"|"end 1") ended=1;; esac; done; [ -n "$seen" ] && [ -n "$ended" ] || echo "${unsure}"; };; esac`;

// value: what looks, in a shell where `here` is the whole path of the folder, whether a program of the user holds a
// file open in it.
export const look = [
    'LC_ALL=C',
    'export LC_ALL',
    `used=$(if [ -d /proc/self/fd ]; then ${linux}; else ${mac}; fi)`,
] as const;

// value: what tells that, and what leaves the folder whole then, ending well.
export const tell = String.raw`[ -z "$used" ] || printf "%s\n" "$used"`;
export const leave = `[ -z "$used" ] || { printf "${leaving}%s\\n%s\\n" "$here" "$used"; exit 0; }`;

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
