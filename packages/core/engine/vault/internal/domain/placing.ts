import { leaf } from '../../../../kernel/configuration/place.ts';
import type { Admin } from '../../../system/contract/root.ts';

// invariant: the folder is under `/run`, which only root writes in and no logout empties. Under `/dev/shm` and
// `/run/user`, systemd deletes what a user left once the last login of that user ends, and every start of Spwn opens and
// ends one.

// value: the folder of a machine its secrets are in, in the memory of the machine, the user it is of, and the folder a
// build before this one used.
const root = '/run';
const folder = `${root}/${leaf}`;
const account = 'admin';
const former = `/dev/shm/${leaf}`;

// value: the one step the vault runs as root in a machine: that folder made for its user alone, or made so again.
export const rooming: Admin = {
    command: {
        args: ['-d', '-m', '0700', '-o', account, '-g', account, folder],
        program: '/usr/bin/install',
    },
    does: `make the folder ${folder} in the memory of the machine, for its user ${account} alone`,
};

export function fileOf(secret: string): string {
    return `${folder}/${secret}`;
}

// value: how a program of the machine is handed a secret, as a person copies it: the file's path, never the value.
export function usedBy(secret: string): string {
    const variable = secret.replaceAll('-', '_').toUpperCase();
    return `${variable}="$(cat ${fileOf(secret)})" your-program`;
}

// value: what ends a value on the input of the command that writes it, so one cut on its way is known and never kept.
export const ending = '=spwn-end';

const [notLinux, noMemory, swaps, strange, unwritten, cut] = [71, 72, 73, 74, 75, 76] as const;

// value: the status that says a machine holds no copy of a secret.
export const absent = 77;

// value: why a machine cannot hold a secret, by the status the scripts below end with. What the machine wrote is never read.
export const reasons: ReadonlyMap<number, string> = new Map([
    [notLinux, 'it does not run Linux'],
    [noMemory, `${root} is not in its memory`],
    [swaps, 'its swap is on, or could not be read, so its memory can reach its disk'],
    [strange, `${folder} is not a folder of its user alone, or could not be made`],
    [unwritten, `a file could not be written or deleted in ${folder}`],
    [cut, 'the value did not arrive whole'],
]);

const opening = ['umask 077', 'export LC_ALL=C PATH=/usr/bin:/bin', `d=${folder}`];

// value: the condition that a path is a real folder, the user's own and closed to every other.
function own(path: string): string {
    return `[ -n "$(find "${path}" -maxdepth 0 -type d -user "$(id -u)" -perm 700 2>/dev/null)" ]`;
}

const alone = `${own('$d')} || exit ${String(strange)}`;
const there = '[ -e "$d" ] || [ -L "$d" ]';

const memory = [
    `[ "$(uname)" = Linux ] || exit ${String(notLinux)}`,
    `awk '$2 == "${root}" { on = $3 } END { exit on != "tmpfs" }' /proc/self/mounts || exit ${String(noMemory)}`,
    `[ -r /proc/swaps ] && [ "$(wc -l </proc/swaps)" -le 1 ] || exit ${String(swaps)}`,
];

// invariant: what a build before this one left is deleted by its own names, in a folder that is the user's own.
function leaving(failed: string): readonly string[] {
    return [
        `o=${former}`,
        `if ${own('$o')}; then`,
        `rm -f "$o/$1" "$o"/.new.*${failed}`,
        'rmdir "$o" 2>/dev/null',
        'fi',
    ];
}

function script(...lines: readonly string[]): string {
    return [...opening, ...lines].join('\n');
}

function asked(said: string, secret?: string): readonly string[] {
    return ['/bin/sh', '-c', said, 'spwn', ...(secret === undefined ? [] : [secret])];
}

// invariant: whether a machine can hold a secret is read there, and nothing is written.
export const looking: readonly string[] = asked(
    script(...memory, `if ${there}; then`, alone, 'fi', 'exit 0'),
);

// invariant: a value is read on the input alone, into a new file of a folder that is the user's own, a real folder, closed
// to every other user, and takes its name once whole. The folder is the one root made (`rooming`): it is never made here.
export function giving(secret: string): readonly string[] {
    const size = String(ending.length);
    return asked(
        script(
            ...memory,
            alone,
            ...leaving(''),
            'rm -f "$d"/.new.*',
            `t=$(mktemp "$d/.new.XXXXXXXXXX") || exit ${String(unwritten)}`,
            `trap 'rm -f "$t" "$t.whole"' EXIT`,
            `cat >"$t" || exit ${String(unwritten)}`,
            `[ "$(tail -c ${size} "$t" | tr -d '\\000')" = '${ending}' ] || exit ${String(cut)}`,
            `head -c "$(($(wc -c <"$t") - ${size}))" "$t" >"$t.whole" || exit ${String(unwritten)}`,
            `[ ! -d "$d/$1" ] && mv -f "$t.whole" "$d/$1" || exit ${String(unwritten)}`,
        ),
        secret,
    );
}

const orUnwritten = ` || exit ${String(unwritten)}`;

// invariant: a secret is taken back from the folder Spwn made alone, with what a hand-over cut on its way left there; one
// already gone is taken back.
export function taking(secret: string): readonly string[] {
    return asked(
        script(
            ...leaving(orUnwritten),
            `${there} || exit 0`,
            alone,
            `rm -f "$d/$1" "$d"/.new.*${orUnwritten}`,
        ),
        secret,
    );
}

// invariant: whether a machine holds a secret is read by the file being there. The file is never opened.
export function holding(secret: string): readonly string[] {
    const none = `exit ${String(absent)}`;
    const said = script(`${there} || ${none}`, alone, `[ -f "$d/$1" ] || ${none}`, 'exit 0');
    return asked(said, secret);
}
