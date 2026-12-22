import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed, noDoor, tooLarge } from '../../../system/contract/errors.ts';
import type { Files, Read } from '../../../system/contract/files.ts';
import { decoded, inHome, most, reading, refusedAs, system } from './walk.ts';
import type { Run } from './walk.ts';

// value: the files of the home of a guest's user a text is read and written in: the four acts of the door of files a
// block needs, and no other.
export type HomeFiles = Pick<Files, 'make' | 'remove' | 'write'> & {
    readonly read: (context: Context, name: string) => Promise<Pick<Read, 'bytes' | 'seen'>>;
};

// value: the word a script is handed for a file that is not there, which no base64 is.
const nothing = '-';

const { base64, basename, chmod, cmp, cp, dirname, find, id, ln, mkdir, mv, rm } = system;

// value: what the scripts of a write open with, after the words of the home: `d` decodes a word, in the flag the
// guest's `base64` takes; `o` refuses a file or a folder of another account; `s` refuses the file at `$p` once it is
// not the bytes that were read, or once there is one where none was.
const helpers = [
    `b=-d; [ "$(printf %s YQ== | ${base64} -d 2> /dev/null)" = a ] || b=-D`,
    `d() { printf %s "$1" | ${base64} $b; }`,
    `u=$(${id} -u); o() { [ -n "$(${find} -H "$1" -prune -user "$u" -print)" ] || exit 78; }`,
    `s() { if [ "$1" = '${nothing}' ]; then if [ -e "$p" ] || [ -L "$p" ]; then exit 81; fi; else [ ! -L "$p" ] && [ -f "$p" ] && d "$1" | ${cmp} -s - "$p" || exit 81; fi; }`,
    `t() { p=$h/$1; g=$(${dirname} -- "$p"); [ -d "$g" ] || exit 72; o "$g"; [ -z "$(${find} -H "$g" -prune \\( -perm -020 -o -perm -002 \\) -print)" ] || exit 83; }`,
    `k() { [ -f "$p" ] || exit 74; [ -z "$(${find} "$p" -links +1 -print)" ] || exit 75; o "$p"; }`,
].join('\n');

// value: each act, `$1` its path from the home, `$2` the bytes that were read there, `$3` the bytes to write and `$4`
// the mode of a file that was not there.
const acts = {
    make: [`w "$1"; c "$1"; umask 077; ${mkdir} -p -- "$h/$1" || exit 82`],
    remove: ['w "$1" || exit 81; c "$1"; t "$1"; k; s "$2"', `${rm} -f -- "$p" || exit 82`],
    write: [
        'w "$1"; c "$1"; t "$1"; [ ! -e "$p" ] || k; s "$2"',
        `n="$g/.$(${basename} -- "$p").spwn.$$"; if [ -e "$n" ] || [ -L "$n" ]; then exit 82; fi; umask 077`,
        `trap '${rm} -f -- "$n"' EXIT`,
        `if [ "$2" = '${nothing}' ]; then (set -C; : > "$n") && ${chmod} "$4" "$n"; else ${cp} -p -- "$p" "$n"; fi || exit 82`,
        `if [ ! -w "$n" ]; then ${chmod} u+w "$n" && r=1 || exit 82; fi`,
        `d "$3" > "$n" && d "$3" | ${cmp} -s - "$n" || exit 82`,
        `if [ "$r" = 1 ]; then ${chmod} u-w "$n" || exit 82; fi`,
        's "$2"',
        `if [ "$2" = '${nothing}' ]; then ${ln} -- "$n" "$p" || exit 81; else ${mv} -f -- "$n" "$p" || exit 82; fi`,
    ],
} as const;

function encoded(bytes: Uint8Array): string {
    return Buffer.from(bytes).toString('base64');
}

async function sumOf(bytes: Uint8Array): Promise<string> {
    return Buffer.from(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes))).toString(
        'hex',
    );
}

// invariant: a file of a guest's home is written by the guest's own commands, as its user, and lands whole in one
// rename or not at all: no link is followed, a file of a second name or of another account, and a folder others can
// write, are refused, and a file that is not the bytes this door read is left. A file kept keeps its mode. The bytes
// read are held here by their sum, so a write names a version this door saw; past 64 KiB nothing is read nor written.
export function guestFiles(machine: string, run: Run): HomeFiles {
    const seen = new Map<string, string>();
    const act = async (
        context: Context,
        path: string,
        lines: readonly string[],
        ...words: readonly string[]
    ): Promise<string> => {
        const ran = await inHome(machine, run, context, { lines, paths: [path], words });
        if (ran.exit !== 0) {
            throw refusedAs(`${machine}: ${path}`, ran.exit);
        }
        return ran.output;
    };
    const was = (path: string, there: boolean, sum: string): string => {
        const held = there ? seen.get(sum) : nothing;
        if (held === undefined) {
            throw changed.of(`${machine}: ${path}`);
        }
        return held;
    };
    return {
        make: async (context, folder) => {
            await act(context, folder, acts.make);
        },
        read: async (context, path) => {
            const bytes = decoded(`${machine}: ${path}`, await act(context, path, reading));
            const sum = await sumOf(bytes);
            seen.set(sum, encoded(bytes));
            return { bytes, seen: { sum, there: true } };
        },
        remove: async (context, path, { sum, there }) => {
            await act(context, path, [helpers, ...acts.remove], was(path, there, sum));
        },
        write: async (context, path, { data, mode, seen: { sum, there } }) => {
            if (data.byteLength > most) {
                throw tooLarge.of(`${machine}: ${path}`);
            }
            const permission = mode.toString(8).padStart(4, '0');
            const held = was(path, there, sum);
            await act(context, path, [helpers, ...acts.write], held, encoded(data), permission);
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
            async (context, command) => await machine.run(context, ...command),
        ),
    );
}
