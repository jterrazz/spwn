import type { Ran } from '../../../../extension/machine.ts';
import { clean, leaf, roots } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { claimed } from '../../../host/host.ts';
import { atHome } from '../../../host/told.ts';
import {
    changed,
    failed,
    link,
    noDoor,
    noFile,
    noFolder,
    notAFile,
    notOwner,
    openFolder,
    otherDisk,
    outside,
    taken,
    tooLarge,
    twoNames,
} from '../../../system/contract/errors.ts';

// value: a command run on the guest, its program and its words handed whole, never read by a shell, and what it is
// handed on its input.
export type Run = (context: Context, command: readonly string[], input?: Value) => Promise<Ran>;

// value: the most bytes a file of a guest is read at, as a file of a home is.
export const most = 64 * 1024;

// value: the most characters the base64 of a file at the bound takes, its line breaks aside.
const mostWords = 4 * Math.ceil(most / 3);

// value: the programs the door's words run, each at its absolute path on the guest's system, never found through the
// guest's PATH, whose first folders are its user's own.
export const system = {
    base64: '/usr/bin/base64',
    basename: '/usr/bin/basename',
    chmod: '/bin/chmod',
    cmp: '/usr/bin/cmp',
    cp: '/bin/cp',
    diff: '/usr/bin/diff',
    dirname: '/usr/bin/dirname',
    find: '/usr/bin/find',
    head: '/usr/bin/head',
    id: '/usr/bin/id',
    ln: '/bin/ln',
    mkdir: '/bin/mkdir',
    mv: '/bin/mv',
    rm: '/bin/rm',
    stat: '/usr/bin/stat',
    sync: '/bin/sync',
    wc: '/usr/bin/wc',
} as const;

// value: the name the guest's shell gives the door's words, as `$0`.
export const said = atHome;

// invariant: what a guest answers a read with is judged by the engine before it is decoded: words past the base64 of
// the bound are too large, words no base64 is fail, and bytes past the bound are too large, whatever the guest said.
export function decoded(where: string, output: string): Uint8Array {
    const words = output.replaceAll(/\s/gu, '');
    if (words.length > mostWords) {
        throw tooLarge.of(where);
    }
    if (words.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/u.test(words)) {
        throw failed.of(`${where} answered no base64`);
    }
    const bytes = atob(words);
    if (bytes.length > most) {
        throw tooLarge.of(where);
    }
    return Uint8Array.from(bytes, (one) => one.codePointAt(0) ?? 0);
}

// value: the words every act of a guest's home opens with, `$1` and `$2` paths from the home: a home the guest does
// not say is 70; `w` walks a path from the home to `$p`, a link at a step or at its end 71, and answers 1 at the first
// step not there; `c` refuses with 77 a path whose step there is, or one above it, the folder another program keeps
// in a root the system gives (its folder beside Spwn's in the root of state, named alike in each root), and a root of
// state that is a link or no folder it can list refuses every path. No word is ever expanded as a pattern, but the
// names of the root of state.
const opened = [
    'h=$HOME; [ -n "$h" ] && [ -d "$h" ] || exit 70',
    'set -f',
    'w() { p=$h; IFS=/; for part in $1; do unset IFS; p=$p/$part; if [ -L "$p" ]; then exit 71; fi; [ -e "$p" ] || return 1; IFS=/; done; unset IFS; return 0; }',
    `c() { s=$h/${roots[0] ?? ''}; if [ -L "$s" ]; then exit 77; fi; [ -e "$s" ] || return 0; [ -d "$s" ] && [ -r "$s" ] && [ -x "$s" ] || exit 77; set +f; for o in "$s"/* "$s"/.[!.]* "$s"/..?*; do set -f; [ -e "$o" ] || [ -L "$o" ] || continue; o=\${o##*/}; [ "$o" = '${leaf}' ] && continue; for r in ${roots.join(' ')}; do k=$h/$r/$o; [ -e "$k" ] || continue; q=$h; IFS=/; for part in $1; do unset IFS; q=$q/$part; [ -e "$q" ] || break; if [ "$q" -ef "$k" ]; then exit 77; fi; IFS=/; done; unset IFS; done; done; set -f; }`,
].join('\n');

// value: the read of a plain file of one name below the home, in base64 so no byte is lost on the way.
export const reading = [
    'w "$1" || exit 73; [ -f "$p" ] || exit 74',
    `[ -z "$(${system.find} "$p" -links +1 -print)" ] || exit 75`,
    `n=$(${system.wc} -c < "$p"); if [ $((n)) -gt ${String(most)} ]; then exit 76; fi; ${system.base64} < "$p"`,
] as const;

// value: what each status of an act of a guest's home is refused as.
const homeRefusals: ReadonlyMap<number, Mode> = new Map([
    [70, noDoor],
    [71, link],
    [72, noFolder],
    [73, noFile],
    [74, notAFile],
    [75, twoNames],
    [76, tooLarge],
    [77, claimed],
    [78, notOwner],
    [80, taken],
    [81, changed],
    [83, openFolder],
]);

// invariant: a path of a guest's home is whole and clean below it: no empty, `.` or `..` step, never absolute.
function below(path: string): boolean {
    return path !== '' && !path.includes('\0') && !path.startsWith('/') && clean(`/${path}`);
}

// value: one act on a guest's home: the words it runs after the ones that walk the home, the paths it is handed, the
// other words after them, and its input.
type Act = {
    readonly input?: undefined | Value;
    readonly lines: readonly string[];
    readonly paths: readonly string[];
    readonly words?: readonly string[];
};

// invariant: every act on a guest's home goes through here, so no path that is not below the home ever runs.
export async function inHome(machine: string, run: Run, context: Context, act: Act): Promise<Ran> {
    for (const path of act.paths) {
        if (!below(path)) {
            throw outside.of(`${machine}: ${path}`);
        }
    }
    const script = [opened, ...act.lines].join('\n');
    const command = ['/bin/sh', '-c', script, said, ...act.paths, ...(act.words ?? [])];
    return await run(context, command, act.input);
}

export function refusedAs(where: string, exit: number): Error {
    if (exit === 79) {
        return otherDisk.of(`${where}: something is mounted in it`);
    }
    if (exit === 89) {
        return otherDisk.of(`${where}: what is mounted there could not be read`);
    }
    return homeRefusals.get(exit)?.of(where) ?? failed.of(`${where} answered exit ${String(exit)}`);
}
