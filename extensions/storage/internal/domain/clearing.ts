import { cacheFolder, rebuilt } from '../../contract/acts.ts';

// value: how a clearing ends when a link stands at the folder or on its way: nothing was removed.
export const throughLink = 3;

// value: what clears one folder below a home, as a shell reads it: `$1` the home, `$2` the folder from it.
// invariant: it walks down from the home one part at a time and stops at a link, so nothing outside the folder is
// reached; it stays on the disk of the folder, so what is mounted inside it is left; a folder not there is cleared; and
// it ends well only once the folder is gone, whatever the tool that removed it answered.
const walk = [
    'cd -- "$1" || exit 1',
    'at=$2',
    'while [ "$at" != "${at#*/}" ]; do one=${at%%/*}; at=${at#*/}; [ ! -L "$one" ] || exit 3; [ -e "$one" ] || exit 0; cd -- "./$one" || exit 1; done',
    '[ ! -L "$at" ] || exit 3',
    '[ -e "$at" ] || exit 0',
    'find "$at" -xdev -delete',
    '[ ! -e "$at" ] && [ ! -L "$at" ]',
].join('; ');

// value: the command that clears one folder of a home, the same for a free and for a step of a Machinefile.
export function clearing(home: string, folder: string): readonly string[] {
    return ['sh', '-c', walk, 'sh', home, folder];
}

// value: the whole path of a folder below a home.
export function within(home: string, folder: string): string {
    return home === '/' ? `/${folder}` : `${home}/${folder}`;
}

// value: why a folder was left, by how its clearing ended.
export function leftBy(exit: number): string {
    return exit === throughLink ? 'a link stands there' : `exit ${String(exit)}`;
}

// value: the folders a machine's free empties when none is typed: every one of the table, or on This Mac the home's
// `.cache` alone.
export function emptiedOn(owned: boolean): readonly string[] {
    return owned ? [cacheFolder] : rebuilt;
}
