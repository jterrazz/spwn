import type { Ran } from '../../../../extension/machine.ts';
import { clean } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import {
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
    'if [ -z "$(find "$f" -prune -type f -links 1 -print)" ]; then exit 75; fi',
].join('\n');

// value: the read: past the bound is 76, else the bytes, in base64 so no byte is lost on the way.
const reading = `${walked}\nn=$(wc -c < "$f"); if [ $((n)) -gt ${String(most)} ]; then exit 76; fi\nbase64 < "$f"`;

// value: the removal of the plain file the walk reached, and of nothing else.
const removing = `${walked}\nrm -f "$f"`;

// value: whether a program is at the path, its links followed: a plain file the user may run is 0, anything else 1.
const holding = 'if [ -f "$1" ] && [ -x "$1" ]; then exit 0; fi; exit 1';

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

function decoded(output: string): Uint8Array {
    const bytes = atob(output.replaceAll(/\s/gu, ''));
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
            if (ran.exit === 0 || ran.exit === 1) {
                return ran.exit === 0;
            }
            throw failed.of(`${machine}: ${path} answered exit ${String(ran.exit)}`);
        },
        read: async (context, folder, name) => decoded(await walk(context, reading, folder, name)),
        remove: async (context, folder, name) => {
            await walk(context, removing, folder, name);
        },
    };
}
