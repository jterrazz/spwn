import type { Home, Ran } from '../../../../extension/machine.ts';
import { clean } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { mountedIn, mounts } from '../../../../kernel/step/mounts.ts';
import {
    changed,
    failed,
    link,
    noDoor,
    noFile,
    noFolder,
    notAFile,
    outside,
    tooLarge,
    twoNames,
} from '../../../system/contract/errors.ts';
import { each } from './many.ts';
import { holding, holdingEach, notHeld, readingEach, readNamed, removing } from './scripts.ts';
import { asideOf, bothKept, kept } from './unfinished.ts';
import { decoded, inHome, reading, refusedAs, said, system } from './walk.ts';
import type { Run } from './walk.ts';

// value: the files of a guest's home an extension reaches, through the guest's own commands (plan amendment 159).
export type Door = {
    readonly installed: (context: Context, path: string) => Promise<boolean>;
    readonly installedEach: (
        context: Context,
        paths: readonly string[],
    ) => Promise<ReadonlyMap<string, boolean>>;
    readonly read: (context: Context, folder: string, name: string) => Promise<Uint8Array>;
    readonly readEach: (
        context: Context,
        folder: string,
        names: readonly string[],
    ) => Promise<ReadonlyMap<string, Uint8Array>>;
    readonly remove: (context: Context, folder: string, name: string) => Promise<void>;
};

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

function whole(path: string): boolean {
    return path !== '/' && !path.includes('\0') && clean(path);
}

// value: the bytes a guest said of a file, or none where the engine refuses what it said.
function readable(where: string, words: string): Uint8Array | undefined {
    try {
        return decoded(where, words);
    } catch {
        return undefined;
    }
}

// invariant: a guest's file door is its own commands, run as its user, in its home alone: a folder that is no clean
// path below the home or a name that is no plain name is refused before anything runs; a link on the way or at the
// file, a file of a second name, a file not there, no plain file, and a file past 64 KiB are refused in the words of
// the files door, and nothing is read or removed; many are asked in one command by the very words that ask one, and one
// refused is left out, never answered; a guest whose home is not said has no door. A program is installed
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
            if (!whole(path)) {
                throw outside.of(`${machine}: ${path}`);
            }
            const ran = await run(context, ['/bin/sh', '-c', holding, said, path]);
            if (ran.exit === 0 || ran.exit === notHeld) {
                return ran.exit === 0;
            }
            throw failed.of(`${machine}: ${path} answered exit ${String(ran.exit)}`);
        },
        installedEach: async (context, paths) =>
            await each(
                machine,
                async (asked) => await run(context, ['/bin/sh', '-c', holdingEach, said, ...asked]),
                paths.filter(whole),
                (_path, exit) => (exit === 0 || exit === notHeld ? exit === 0 : undefined),
            ),
        readEach: async (context, folder, names) => {
            if (!folderOf(folder)) {
                throw outside.of(`${machine}: ${folder}`);
            }
            return await each(
                machine,
                async (asked) =>
                    await run(context, ['/bin/sh', '-c', readingEach, said, folder, ...asked]),
                names.filter(plain),
                (name, exit, words) =>
                    exit === 0 ? readable(`${machine}: ${folder}/${name}`, words) : undefined,
            );
        },
        read: async (context, folder, name) =>
            decoded(`${machine}: ${folder}/${name}`, await walk(context, readNamed, folder, name)),
        remove: async (context, folder, name) => {
            await walk(context, removing, folder, name);
        },
    };
}

// value: each act of a guest's home, after the words it opens with. A folder not there is 72, a name not there 73, no
// plain file 74, a file of a second name 75, a file past 64 KiB 76, a file of another account 78, a folder of another
// disk 79, or one mounted in it, a place that holds something 80, a folder that changed while it was copied 81, a
// change that failed 82, another folder left under the name an erase gave it 87, the one erased 88, mounts that could not be read 89,
// value: a source that changed once its copy landed 90, one something was mounted in since 91, or whose mounts could not be read then 92.
const { basename, cp, diff, dirname, find, head, id, mkdir, mv, rm, stat, wc } = system;

// value: what the folder stood in is, in the words of a Linux guest or else of a Mac's: its device, its number and when
// it was made, for a number is given again once its folder went.
const identity = `$(${stat} -c %d:%i:%W . 2> /dev/null || ${stat} -f %d:%i:%B .)`;

// value: `n` ends well when nothing is mounted at a folder or in it, and else with the status it is refused as.
const unmounted = `${mounts}\nn() { mounted "$1"; case $? in (0) return 0;; (${String(mountedIn)}) return 79;; (*) return 89;; esac; }`;

const acts = {
    erase: [
        unmounted,
        'w "$1" || exit 72; [ -d "$p" ] || exit 72; f=$p; c "$1"',
        'cd -P -- "$f" || exit 82; [ . -ef "$f" ] && [ ! -L "$f" ] || exit 81',
        `[ -z "$2" ] || [ "${identity}" = "$2" ] || exit 81`,
        `u=$(${id} -u); [ -z "$(${find} . ! -user "$u" -print | ${head} -n 1)" ] || exit 78`,
        `[ "$(${find} . | ${wc} -l)" -eq "$(${find} . -xdev | ${wc} -l)" ] || exit 79`,
        `d="$(${dirname} -- "$f")/.$(${basename} -- "$f").erased.$$"`,
        `b() { if [ ! -e "$f" ] && [ ! -L "$f" ] && ${mv} -- "$d" "$f"; then exit "$1"; fi; printf %s "$$"; [ "$1" -ne 81 ] || exit 87; exit 88; }`,
        'n "$f" || exit $?; if [ -e "$d" ] || [ -L "$d" ]; then exit 82; fi',
        `${mv} -- "$f" "$d" || exit 82`,
        'if [ -L "$d" ] || [ ! . -ef "$d" ]; then b 81; fi; n "$d" || b $?',
        `cd / && ${rm} -rf -- "$d" && exit 0; if [ -e "$d" ] || [ -L "$d" ]; then printf %s "$$"; exit 88; fi; exit 82`,
    ],
    holds: ['w "$1" || exit 1; [ -d "$p" ] || exit 1; exit 0'],
    home: ['printf %s "$h"'],
    identity: [
        'w "$1" || exit 1; [ -d "$p" ] || exit 1',
        `cd -P -- "$p" || exit 82; printf %s "${identity}"`,
    ],
    claims: ['c "$1"'],
    make: [`w "$1"; c "$1"; ${mkdir} -p -- "$h/$1" || exit 82`],
    move: [
        unmounted,
        'w "$1" || exit 72; [ -d "$p" ] || exit 72; f=$p; c "$1"; c "$2"',
        'if w "$2"; then exit 80; fi; t=$h/$2; n "$f" || exit $?',
        `[ -z "$(${find} "$f" -type l -print | ${head} -n 1)" ] || exit 71`,
        `[ -z "$(${find} "$f" ! -type d -links +1 -print | ${head} -n 1)" ] || exit 75`,
        `g=$(${dirname} -- "$t"); [ -d "$g" ] || exit 72; n="$g/.$(${basename} -- "$t").moving.$$"`,
        `${cp} -Rp -- "$f" "$n" || { ${rm} -rf -- "$n"; exit 81; }`,
        `n "$f" || { s=$?; ${rm} -rf -- "$n"; exit "$s"; }`,
        // invariant: the source is read again while its copy still has a name of Spwn's own, which goes with a refusal.
        // A copy at its place may hold what another program wrote since, so it is never removed.
        `${diff} -r -- "$f" "$n" > /dev/null || { ${rm} -rf -- "$n"; exit 81; }`,
        `if [ -e "$t" ] || [ -L "$t" ]; then ${rm} -rf -- "$n"; exit 80; fi`,
        `${mv} -- "$n" "$t" || { ${rm} -rf -- "$n"; exit 82; }`,
        // invariant: a folder made at the place since takes the copy inside it, still under Spwn's own name: the copy goes,
        // and that folder is another program's.
        `i="$t/$(${basename} -- "$n")"; if [ -d "$i" ]; then ${rm} -rf -- "$i"; exit 80; fi`,
        `${diff} -r -- "$f" "$t" > /dev/null || exit 90`,
        'n "$f"; case $? in (0) ;; (79) exit 91;; (*) exit 92;; esac',
        `${rm} -rf -- "$f"`,
    ],
    read: reading,
} as const;

// invariant: a guest that tells a folder by anything but its three words tells none, and that is an error. One that says
// no moment it was made is not sure.
function identityIn(
    [made, where]: readonly [string, string],
    { exit, output }: Ran,
): Awaited<ReturnType<Home['identity']>> {
    if (exit !== 0) {
        return { is: '', sure: true };
    }
    if (!/^\d+:\d+:\S+$/u.test(output)) {
        throw failed.of(`${where} answered no identity`);
    }
    return { is: `${made}${output}`, sure: !/:(?:0|-)$/u.test(output) };
}

// invariant: a guest's home is its own commands, run as its user, each path a word handed to its shell and never
// written in its words, the one door of its files beside `guestDoor`: a path that is no clean path below the home is
// refused before anything runs; a link at a path or on its way is refused and never followed; a folder another program
// keeps is never changed; an erase is judged whole (a file of another account, a folder of another disk) before
// anything goes, and takes the very folder it judged, so one put at its name meanwhile is given its name back and kept,
// as is one something was mounted in; what an erase could not finish is said by the name it has now;
// a move refuses a place that holds something, and a source holding a link or a file of a second name, before anything
// is copied, and lands the copy in one rename before the source goes, or keeps both where the source changed since; it
// holds to what `Home` says. The identity of a folder begins with the creation of its machine, for two guests of one
// image number their folders alike.
export function guestHome(machine: string, run: Run, creation = ''): Home {
    const made = `${creation}/`;
    const act = async (
        context: Context,
        name: keyof typeof acts,
        paths: readonly string[] = [],
        words: readonly string[] = [],
    ): Promise<Ran> => {
        const ran = await inHome(machine, run, context, { lines: acts[name], paths, words });
        const answered = { holds: 1, identity: 1, read: 73 }[name as string];
        if (ran.exit === 0 || ran.exit === answered) {
            return ran;
        }
        const both = kept.get(ran.exit);
        if (both !== undefined) {
            throw bothKept([machine, ...paths], both);
        }
        throw ran.exit === 87 || ran.exit === 88
            ? asideOf(machine, paths[0] ?? '', ran)
            : refusedAs(`${machine}: ${paths.join(' ')}`, ran.exit);
    };
    return {
        erase: async (context, folder, is) => {
            if (is !== undefined && (is === made || !is.startsWith(made))) {
                throw changed.of(`${machine}: ${folder}`);
            }
            await act(context, 'erase', [folder], is === undefined ? [] : [is.slice(made.length)]);
        },
        holds: async (context, folder) => {
            const ran = await act(context, 'holds', [folder]);
            return ran.exit === 0;
        },
        identity: async (context, folder) => {
            const ran = await act(context, 'identity', [folder]);
            return identityIn([made, `${machine}: ${folder}`], ran);
        },
        make: async (context, folder) => {
            await act(context, 'make', [folder]);
        },
        move: async (context, from, to) => {
            await act(context, 'move', [from, to]);
        },
        read: async (context, file) => {
            const ran = await act(context, 'read', [file]);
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
            await act(context, 'claims', [name]);
            return [name, true];
        },
    };
}
