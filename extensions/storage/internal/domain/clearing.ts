import { mountedIn, mounts, mountsUnread } from '@spwn/core/extension';

import { cacheFolder, rebuilt } from '../../contract/acts.ts';
import { leaveUsed, look, tell } from './using.ts';

// value: how a clearing ends when a link stands at the folder or on its way: nothing was removed.
export const throughLink = 3;

// value: how it ends when it is not handed a whole path as the home and a folder of the table: nothing was removed.
const notNamed = 6;

// value: what it answers of a folder that is not there.
export const notThere = 'not there';

// invariant: a folder with a mount in it, or of which it cannot tell, is left whole. A look takes a while, so what is
// mounted is read again after it. A plain file at the name holds nothing, and goes.
const whole = '[ ! -d "$at" ] || mounted "$at" || exit $?';

// value: what clears one folder below a home, as a shell reads it: `$1` the home, `$2` the folder from it.
// invariant: it takes a whole path and a folder of the table alone, walks down from the home one part at a time and
// stops at a link, so nothing outside the folder is reached; a folder with a mount in it is left whole; a
// folder not there is said so.
const reach: readonly string[] = [
    mounts,
    'LC_ALL=C; export LC_ALL',
    `case "$1" in (/*) ;; (*) exit ${String(notNamed)};; esac`,
    `case "$1/" in (*/../*|*/./*) exit ${String(notNamed)};; esac`,
    `case "$2" in (${rebuilt.map((folder) => `'${folder}'`).join('|')}) ;; (*) exit ${String(notNamed)};; esac`,
    'cd -- "$1" || exit 1',
    'at=$2',
    `while [ "$at" != "\${at#*/}" ]; do one=\${at%%/*}; at=\${at#*/}; [ ! -L "$one" ] || exit 3; [ -e "$one" ] || { echo '${notThere}'; exit 0; }; cd -- "./$one" || exit 1; done`,
    '[ ! -L "$at" ] || exit 3',
    `[ -e "$at" ] || { echo '${notThere}'; exit 0; }`,
    `here=$(pwd -P && echo x) || exit 1; here=\${here%?x}`,
    `here="\${here%/}/$at"`,
    whole,
];

// invariant: it ends well only once the folder is gone, whatever the tool that removed it answered.
const empty = ['find "$at" -xdev -delete', '[ ! -e "$at" ] && [ ! -L "$at" ]'];

function run(lines: readonly string[], home: string, folder: string): readonly string[] {
    return ['sh', '-c', lines.join('\n'), 'sh', home, folder];
}

// value: the command that clears one folder of a home, the same for a free and for a step of a Machinefile.
export function clearing(home: string, folder: string): readonly string[] {
    return run([...reach, ...empty], home, folder);
}

// value: the same with nobody there: a folder in use, or of which it cannot tell, is left whole, said, and ends well.
export function clearingUnused(home: string, folder: string): readonly string[] {
    return run([...reach, ...look, leaveUsed, whole, ...empty], home, folder);
}

// value: the look alone, which removes nothing.
export function looking(home: string, folder: string): readonly string[] {
    return run([...reach, ...look, tell], home, folder);
}

// value: the whole path of a folder below a home.
export function within(home: string, folder: string): string {
    return home === '/' ? `/${folder}` : `${home}/${folder}`;
}

const reasons: ReadonlyMap<number, string> = new Map([
    [throughLink, 'a link stands there'],
    [mountedIn, 'something is mounted in it'],
    [mountsUnread, 'what is mounted there could not be read'],
    [notNamed, 'no whole path of a cache folder'],
]);

// value: why a folder was left, by how its clearing ended.
export function leftBy(exit: number): string {
    return reasons.get(exit) ?? `exit ${String(exit)}`;
}

// value: the folders a machine's Machinefile empties, on This Mac `.cache` alone.
export function emptiedOn(owned: boolean): readonly string[] {
    return owned ? [cacheFolder] : rebuilt;
}
