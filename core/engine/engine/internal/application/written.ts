import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../kernel/secret/value.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import { changed, failed, noDoor, tooLarge } from '../../../system/contract/errors.ts';
import type { Files, Read } from '../../../system/contract/files.ts';
import { ShutError } from '../../../system/contract/shut.ts';
import { decoded, inHome, most, reading, refusedAs, system } from './walk.ts';
import type { Run } from './walk.ts';

// value: the files of the home of a guest's user a text is read and written in: the four acts of the door of files a
// block needs, and no other, and the most bytes a file of it takes.
export type HomeFiles = Pick<Files, 'make' | 'remove' | 'write'> & {
    readonly most: number;
    readonly read: (context: Context, name: string) => Promise<Pick<Read, 'bytes' | 'seen'>>;
};

// value: the word a script is handed for a file that is not there, which no base64 is.
const nothing = '-';

// invariant: the bytes of a file are handed to a command on its input, never as words, which any program of the guest
// may read while it runs and its agent keeps. A setting reaches only the files named here all the same, and none that
// may hold a secret is ever named.
export const settable: readonly string[] = ['.ssh/authorized_keys'];

// value: what the name of a copy ends with that a repair said to a person makes, and that no act of this door makes.
export const repaired = '.spwn-copy';

// value: the line that ends what an act is handed, which no base64 is.
const ended = '.';

const { base64, basename, chmod, cmp, cp, dirname, find, head, id, ln, mkdir, mv, rm, sync } =
    system;

// value: what the scripts open with, after the words of the home: `x` ends on a status and says where, from the home;
// `d` decodes a word, in the flag the guest's `base64` takes; `o` refuses a file or a folder of another account; `s`
// refuses the file at `$p` once it is not the bytes that were read, or once there is one where none was; `t` holds the
// folder of `$p`, the nearest one there, to be its user's, closed to its group and to others, and open to its user; `k`
// holds the file at `$p` to be a plain one of one name, and its user's.
const helpers = [
    `x() { q=\${2#"$h"}; q=\${q#/}; printf %s "\${q:-.}"; exit "$1"; }`,
    `b=-d; [ "$(printf %s YQ== | ${base64} -d 2> /dev/null)" = a ] || b=-D`,
    `d() { printf %s "$1" | ${base64} $b; }`,
    `u=$(${id} -u); o() { [ -n "$(${find} -H "$1" -prune -user "$u" -print)" ] || x 78 "$1"; }`,
    `s() { if [ "$1" = '${nothing}' ]; then if [ -e "$p" ] || [ -L "$p" ]; then exit 81; fi; else [ ! -L "$p" ] && [ -f "$p" ] && d "$1" | ${cmp} -s - "$p" || exit 81; fi; }`,
    // invariant: what an act is handed is read whole before anything is done: the bytes read in `was`, those to write in
    // `new`, then the line that ends them; one cut on its way stops the act with the file as it was.
    `i() { i=$(/bin/cat); [ "$(printf '%s\\n' "$i" | ${head} -n 3 | /usr/bin/tail -n 1)" = '${ended}' ] || exit 82; was=$(printf '%s\\n' "$i" | ${head} -n 1); new=$(printf '%s\\n' "$i" | ${head} -n 2 | /usr/bin/tail -n 1); }`,
    // invariant: a folder that is not there while its copy stands is the owner's, cut out of a repair: never made anew.
    `v() { if [ ! -e "$1" ] && [ ! -L "$1" ] && [ -d "$1${repaired}" ]; then x 86 "$1"; fi; }`,
    `t() { g=$(${dirname} -- "$p"); [ -d "$g" ] || x 74 "$g"; o "$g"; [ -z "$(${find} -H "$g" -prune \\( -perm -020 -o -perm -002 \\) -print)" ] || x 83 "$g"; [ -w "$g" ] && [ -x "$g" ] || x 84 "$g"; }`,
    `k() { [ -f "$p" ] || exit 74; [ -z "$(${find} "$p" -links +1 -print)" ] || exit 75; o "$p"; }`,
].join('\n');

// value: the copies a cut write left beside the file, taken away by the next one: plain files of the very name a write
// gives its copy, and no other.
const swept = `m=$(${basename} -- "$p"); set +f; for f in "$g/.$m.spwn."*; do case \${f##*.spwn.} in '' | *[!0-9]*) continue ;; esac; if [ -f "$f" ] && [ ! -L "$f" ]; then ${rm} -f -- "$f"; fi; done; set -f`;

// value: each act, `$1` its path from the home, `$2` the mode of a file that was not there; `was` the bytes that were
// read there and `new` the bytes to write, from its input. A read asks all a write asks, so a plan says what its write would refuse.
const acts = {
    make: [
        'v "$h/$1"; c "$1"; if w "$1"; then [ -d "$p" ] || exit 74; exit 0; fi; t; umask 077',
        `${mkdir} -p -- "$h/$1" || exit 82`,
    ],
    read: [
        `y=$h/$(${dirname} -- "$1"); if [ -L "$y" ]; then x 71 "$y"; fi; v "$y"`,
        'w "$1"; e=$?; c "$1"; t; [ "$e" = 0 ] || exit 73; k; [ -r "$p" ] || exit 85',
        ...reading.slice(2),
    ],
    remove: ['i; w "$1" || exit 81; c "$1"; t; k; s "$was"', `${rm} -f -- "$p" || exit 82`],
    write: [
        `i; w "$1"; c "$1"; [ -d "$(${dirname} -- "$h/$1")" ] || exit 72; t; [ ! -e "$p" ] || k; s "$was"`,
        swept,
        'n="$g/.$m.spwn.$$"; if [ -e "$n" ] || [ -L "$n" ]; then exit 82; fi; umask 077',
        `trap '${rm} -f -- "$n"' EXIT`,
        `if [ "$was" = '${nothing}' ]; then (set -C; : > "$n") || exit 82; ${chmod} "$2" "$n" || exit 87; else ${cp} -p -- "$p" "$n" || exit 82; fi`,
        `if [ ! -w "$n" ]; then ${chmod} u+w "$n" && r=1 || exit 87; fi`,
        `d "$new" > "$n" && d "$new" | ${cmp} -s - "$n" || exit 82`,
        `if [ "$r" = 1 ]; then ${chmod} u-w "$n" || exit 87; fi`,
        `${sync} "$n" 2> /dev/null || ${sync} || exit 82`,
        's "$was"',
        `if [ "$was" = '${nothing}' ]; then ${ln} -- "$n" "$p" || exit 81; else ${mv} -f -- "$n" "$p" || exit 82; fi`,
    ],
} as const;

// value: the statuses that say a mode shuts its own user out, that the disk took no write or no mode, or that a repair
// was cut.
const shut = new Map([
    [82, 'room'],
    [84, 'folder'],
    [85, 'file'],
    [86, 'copy'],
    [87, 'mode'],
] as const);

// invariant: where a guest says an act stopped is believed only when it is the path asked or a folder on its way.
function stopped(machine: string, path: string, exit: number, output: string): Error {
    const place = output === '.' || path.startsWith(`${output}/`) ? output : path;
    const kind = [...shut].find(([status]) => status === exit)?.[1];
    const where = `${machine}: ${output === '' ? path : place}`;
    return kind === undefined ? refusedAs(where, exit) : failed.because(where, new ShutError(kind));
}

// value: what an act is handed: the bytes read, those to write, each one line of base64, and its end.
function handed(before: string, data: string): Value {
    return hold('', new TextEncoder().encode([before, data, ended, ''].join('\n')));
}

function encoded(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64');
}

async function sumOf(bytes: Uint8Array): Promise<string> {
    return Buffer.from(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))).toString(
        'hex',
    );
}

// invariant: a file of a guest's home is written by the guest's own commands, as its user, and lands whole in one
// rename or not at all, on the disk before it has the name: no link is followed, a file of a second name or of another
// account, and a folder others can write, are refused, and a file that is not the bytes this door read is left. A file
// kept keeps its mode. The bytes read are held here by their sum, so a write names a version this door saw; past 64 KiB
// nothing is read nor written.
export function guestFiles(machine: string, run: Run, only?: readonly string[]): HomeFiles {
    const seen = new Map<string, string>();
    const act = async (
        context: Context,
        path: string,
        lines: readonly string[],
        given: Pick<Parameters<typeof inHome>[3], 'input' | 'words'> = {},
    ): Promise<string> => {
        const ran = await inHome(machine, run, context, { lines, paths: [path], ...given });
        if (ran.exit !== 0) {
            throw stopped(machine, path, ran.exit, ran.output);
        }
        return ran.output;
    };
    // invariant: a file is read, written and removed by its very name alone; a folder on its way is only made.
    const held = (path: string, allowed: (file: string) => boolean): void => {
        if (only?.some(allowed) === false) {
            throw new Error(`a setting writes no ${path} in a machine, only ${only.join(', ')}`);
        }
    };
    const was = (path: string, there: boolean, sum: string): string => {
        const bytes = there ? seen.get(sum) : nothing;
        if (bytes === undefined) {
            throw changed.of(`${machine}: ${path}`);
        }
        return bytes;
    };
    return {
        make: async (context, folder) => {
            held(folder, (file) => file.startsWith(`${folder}/`));
            await act(context, folder, [helpers, ...acts.make]);
        },
        most,
        read: async (context, path) => {
            held(path, (file) => file === path);
            const said = await act(context, path, [helpers, ...acts.read]);
            const bytes = decoded(`${machine}: ${path}`, said);
            const sum = await sumOf(bytes);
            seen.set(sum, encoded(bytes));
            return { bytes, seen: { sum, there: true } };
        },
        remove: async (context, path, { sum, there }) => {
            held(path, (file) => file === path);
            await act(context, path, [helpers, ...acts.remove], {
                input: handed(was(path, there, sum), ''),
            });
        },
        write: async (context, path, { data, mode, seen: { sum, there } }) => {
            held(path, (file) => file === path);
            if (data.byteLength > most) {
                throw tooLarge.of(`${machine}: ${path}`);
            }
            const permission = mode.toString(8).padStart(4, '0');
            await act(context, path, [helpers, ...acts.write], {
                input: handed(was(path, there, sum), encoded(data)),
                words: [permission],
            });
        },
    };
}

// invariant: the home of a guest alone: This Mac's is never opened here, so no setting reaches it through this door.
export async function guestHomes(_context: Context, machine: Machine): Promise<HomeFiles> {
    if (!machine.guest()) {
        throw noDoor.of(machine.name());
    }
    return await Promise.resolve(
        guestFiles(
            machine.name(),
            async (context, command, input) =>
                input === undefined
                    ? await machine.run(context, ...command)
                    : await machine.runGiven(context, input, ...command),
            settable,
        ),
    );
}
