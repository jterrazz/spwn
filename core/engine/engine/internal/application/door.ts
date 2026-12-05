import type { Home, Ran } from '../../../../extension/machine.ts';
import { clean, leaf, roots } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { claimed } from '../../../host/host.ts';
import {
    changed,
    failed,
    link,
    noDoor,
    noFile,
    noFolder,
    notAFile,
    notOwner,
    otherDisk,
    outside,
    taken,
    tooLarge,
    twoNames,
} from '../../../system/contract/errors.ts';

// value: a command run on the guest, its program and its words handed whole, never read by a shell.
export type Run = (context: Context, command: readonly string[]) => Promise<Ran>;

// value: the files of a guest's home an extension reaches, through the guest's own commands (plan amendment 159).
export type Door = {
    readonly installed: (context: Context, path: string) => Promise<boolean>;
    readonly read: (context: Context, folder: string, name: string) => Promise<Uint8Array>;
    readonly remove: (context: Context, folder: string, name: string) => Promise<void>;
};

// value: the most bytes a file of a guest is read at, as a file of a home is.
const most = 64 * 1024;

// value: the most characters the base64 of a file at the bound takes, its line breaks aside.
const mostWords = 4 * Math.ceil(most / 3);

// value: the programs the door's words run, each at its absolute path on the guest's system, never found through the
// guest's PATH, whose first folders are its user's own.
const system = {
    base64: '/usr/bin/base64',
    basename: '/usr/bin/basename',
    cp: '/bin/cp',
    diff: '/usr/bin/diff',
    dirname: '/usr/bin/dirname',
    find: '/usr/bin/find',
    head: '/usr/bin/head',
    id: '/usr/bin/id',
    mkdir: '/bin/mkdir',
    mv: '/bin/mv',
    rm: '/bin/rm',
    wc: '/usr/bin/wc',
} as const;

// value: how the door's words end when a program is not at the path asked: a status of its own, never a run's 1.
const notHeld = 69;

// value: the name the guest's shell gives the door's words, as `$0`.
const said = 'spwn-door';

// value: the walk from the guest's home to a plain file of one name, right under a folder of it, `$1` the folder and
// `$2` the name: a home the guest does not say is 70, a link on the way or at the file 71, a folder not there 72, no
// file 73, no plain file 74, a file of a second name 75. Each step is a folder the walk tests before it goes on, and
// no word is ever expanded as a pattern.
const walked = [
    'h=$HOME; [ -n "$h" ] && [ -d "$h" ] || exit 70',
    'set -f; p=$h; IFS=/',
    'for part in $1; do p=$p/$part; if [ -L "$p" ]; then exit 71; fi; if [ ! -d "$p" ]; then exit 72; fi; done',
    'unset IFS; f=$p/$2',
    'if [ -L "$f" ]; then exit 71; fi',
    'if [ ! -e "$f" ]; then exit 73; fi',
    'if [ ! -f "$f" ]; then exit 74; fi',
    `if [ -z "$(${system.find} "$f" -prune -type f -links 1 -print)" ]; then exit 75; fi`,
].join('\n');

// value: the read: past the bound is 76, else the bytes, in base64 so no byte is lost on the way.
const reading = `${walked}\nn=$(${system.wc} -c < "$f"); if [ $((n)) -gt ${String(most)} ]; then exit 76; fi\n${system.base64} < "$f"`;

// value: the removal of the plain file the walk reached, and of nothing else.
const removing = `${walked}\n${system.rm} -f "$f"`;

// value: whether a program is at the path, its links followed: a plain file the user may run is 0, anything else is
// the door's own status for none.
const holding = `if [ -f "$1" ] && [ -x "$1" ]; then exit 0; fi; exit ${String(notHeld)}`;

// value: what each status of the walk is refused as.
const walkedRefusals: ReadonlyMap<number, Mode> = new Map([
    [71, link],
    [72, noFolder],
    [73, noFile],
    [74, notAFile],
    [75, twoNames],
    [76, tooLarge],
]);

function folderOf(folder: string): boolean {
    return folder !== '' && !folder.includes('\0') && clean(`/${folder}`);
}

function plain(name: string): boolean {
    return name !== '' && name !== '.' && name !== '..' && !/[/\\\0]/u.test(name);
}

// invariant: what a guest answers a read with is judged by the engine before it is decoded: words past the base64 of
// the bound are too large, words no base64 is fail, and bytes past the bound are too large, whatever the guest said.
function decoded(where: string, output: string): Uint8Array {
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

// invariant: a guest's file door is its own commands, run as its user, in its home alone: a folder that is no clean
// path below the home or a name that is no plain name is refused before anything runs; a link on the way or at the
// file, a file of a second name, a file not there, no plain file, and a file past 64 KiB are refused in the words of
// the files door, and nothing is read or removed; a guest whose home is not said has no door. A program is installed
// when a plain file its user may run is at the absolute clean path, its links followed, and the program never runs.
export function guestDoor(machine: string, run: Run): Door {
    const walk = async (context: Context, script: string, folder: string, name: string) => {
        if (!folderOf(folder) || !plain(name)) {
            throw outside.of(`${machine}: ${folder}/${name}`);
        }
        const ran = await run(context, ['/bin/sh', '-c', script, said, folder, name]);
        if (ran.exit === 0) {
            return ran.output;
        }
        if (ran.exit === 70) {
            throw noDoor.of(machine);
        }
        const refusal = walkedRefusals.get(ran.exit);
        throw refusal === undefined
            ? failed.of(`${machine}: ${folder}/${name} answered exit ${String(ran.exit)}`)
            : refusal.of(`${machine}: ${folder}/${name}`);
    };
    return {
        installed: async (context, path) => {
            if (path === '/' || path.includes('\0') || !clean(path)) {
                throw outside.of(`${machine}: ${path}`);
            }
            const ran = await run(context, ['/bin/sh', '-c', holding, said, path]);
            if (ran.exit === 0 || ran.exit === notHeld) {
                return ran.exit === 0;
            }
            throw failed.of(`${machine}: ${path} answered exit ${String(ran.exit)}`);
        },
        read: async (context, folder, name) =>
            decoded(`${machine}: ${folder}/${name}`, await walk(context, reading, folder, name)),
        remove: async (context, folder, name) => {
            await walk(context, removing, folder, name);
        },
    };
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

// value: each act of a guest's home, after the words it opens with. A folder not there is 72, a name not there 73, no
// plain file 74, a file of a second name 75, a file past 64 KiB 76, a file of another account 78, a folder of another
// disk 79, a place that holds something 80, a folder that changed while it was copied 81, a change that failed 82.
const { base64, basename, cp, diff, dirname, find, head, id, mkdir, mv, rm, wc } = system;
const acts = {
    erase: [
        'w "$1" || exit 72; [ -d "$p" ] || exit 72; f=$p; c "$1"',
        `u=$(${id} -u); [ -z "$(${find} "$f" ! -user "$u" -print | ${head} -n 1)" ] || exit 78`,
        `[ "$(${find} "$f" | ${wc} -l)" -eq "$(${find} "$f" -xdev | ${wc} -l)" ] || exit 79`,
        `d="$(${dirname} -- "$f")/.$(${basename} -- "$f").erased.$$"`,
        `${mv} -- "$f" "$d" || exit 82; ${rm} -rf -- "$d"`,
    ],
    holds: ['w "$1" || exit 1; [ -d "$p" ] || exit 1; exit 0'],
    home: ['printf %s "$h"'],
    claims: ['c "$1"'],
    make: [`w "$1"; c "$1"; ${mkdir} -p -- "$h/$1" || exit 82`],
    move: [
        'w "$1" || exit 72; [ -d "$p" ] || exit 72; f=$p; c "$1"; c "$2"',
        'if w "$2"; then exit 80; fi; t=$h/$2',
        `[ -z "$(${find} "$f" -type l -print | ${head} -n 1)" ] || exit 71`,
        `[ -z "$(${find} "$f" ! -type d -links +1 -print | ${head} -n 1)" ] || exit 75`,
        `g=$(${dirname} -- "$t"); [ -d "$g" ] || exit 72; n="$g/.$(${basename} -- "$t").moving.$$"`,
        `${cp} -Rp -- "$f" "$n" && ${diff} -r -- "$f" "$n" > /dev/null || { ${rm} -rf -- "$n"; exit 81; }`,
        `if [ -e "$t" ] || [ -L "$t" ]; then ${rm} -rf -- "$n"; exit 80; fi`,
        `${mv} -- "$n" "$t" || { ${rm} -rf -- "$n"; exit 82; }`,
        `${diff} -r -- "$f" "$t" > /dev/null || exit 81`,
        `${rm} -rf -- "$f"`,
    ],
    read: [
        'w "$1" || exit 73; [ -f "$p" ] || exit 74',
        `[ -z "$(${find} "$p" -links +1 -print)" ] || exit 75`,
        `n=$(${wc} -c < "$p"); if [ $((n)) -gt ${String(most)} ]; then exit 76; fi; ${base64} < "$p"`,
    ],
} as const;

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
    [79, otherDisk],
    [80, taken],
    [81, changed],
]);

// invariant: a path of a guest's home is whole and clean below it: no empty, `.` or `..` step, never absolute.
function below(path: string): boolean {
    return path !== '' && !path.includes('\0') && !path.startsWith('/') && clean(`/${path}`);
}

// invariant: a guest's home is its own commands, run as its user, each path a word handed to its shell and never
// written in its words, the one door of its files beside `guestDoor`: a path that is no clean path below the home is
// refused before anything runs; a link at a path or on its way is refused and never followed; a folder another program
// keeps is never changed; an erase is judged whole (a file of another account, a folder of another disk) before
// anything goes; a move refuses a place that holds something, and a source holding a link or a file of a second name,
// before anything is copied, and lands the copy in one rename before the source goes; it holds to what `Home` says.
export function guestHome(machine: string, run: Run): Home {
    const act = async (
        context: Context,
        name: keyof typeof acts,
        ...paths: readonly string[]
    ): Promise<Ran> => {
        for (const path of paths) {
            if (!below(path)) {
                throw outside.of(`${machine}: ${path}`);
            }
        }
        const script = [opened, ...acts[name]].join('\n');
        const ran = await run(context, ['/bin/sh', '-c', script, said, ...paths]);
        if (ran.exit === 0 || (ran.exit === 1 && name === 'holds')) {
            return ran;
        }
        if (ran.exit === 73 && name === 'read') {
            return ran;
        }
        const refusal = homeRefusals.get(ran.exit);
        throw refusal === undefined
            ? failed.of(`${machine}: ${paths.join(' ')} answered exit ${String(ran.exit)}`)
            : refusal.of(`${machine}: ${paths.join(' ')}`);
    };
    return {
        erase: async (context, folder) => {
            await act(context, 'erase', folder);
        },
        holds: async (context, folder) => {
            const ran = await act(context, 'holds', folder);
            return ran.exit === 0;
        },
        make: async (context, folder) => {
            await act(context, 'make', folder);
        },
        move: async (context, from, to) => {
            await act(context, 'move', from, to);
        },
        read: async (context, file) => {
            const ran = await act(context, 'read', file);
            return ran.exit === 0
                ? [decoded(`${machine}: ${file}`, ran.output), true]
                : [new Uint8Array(), false];
        },
        within: async (context, path) => {
            const { output: home } = await act(context, 'home');
            const prefix = `${home === '/' ? '' : home}/`;
            if (!clean(path) || !path.startsWith(prefix) || path === prefix) {
                return ['', false];
            }
            const name = path.slice(prefix.length);
            await act(context, 'claims', name);
            return [name, true];
        },
    };
}
