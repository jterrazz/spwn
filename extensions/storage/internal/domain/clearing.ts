import { cacheFolder, rebuilt } from '../../contract/acts.ts';

// value: how a clearing ends when a link stands at the folder or on its way: nothing was removed.
export const throughLink = 3;

// value: how a clearing ends when a disk or another folder is mounted at the folder or inside it: nothing was removed.
export const mountedIn = 4;

// value: what clears one folder below a home, as a shell reads it: `$1` the home, `$2` the folder from it.
// invariant: it walks down from the home one part at a time and stops at a link, so nothing outside the folder is
// reached; a folder with a mount in it is left whole where the system lists its mounts, since one of the same disk looks
// like any folder to `find`, and elsewhere `-xdev` keeps to the disk of the folder; a folder not there is cleared; and it
// ends well only once the folder is gone, whatever the tool that removed it answered.
const walk = [
    'cd -- "$1" || exit 1',
    'at=$2',
    `while [ "$at" != "\${at#*/}" ]; do one=\${at%%/*}; at=\${at#*/}; [ ! -L "$one" ] || exit 3; [ -e "$one" ] || exit 0; cd -- "./$one" || exit 1; done`,
    '[ ! -L "$at" ] || exit 3',
    '[ -e "$at" ] || exit 0',
    'here=$(pwd -P) || exit 1',
    `here="\${here%/}/$at"`,
    'if [ -r /proc/self/mountinfo ]; then while read -r a b c d on e; do case "$on" in "$here"|"$here"/*) exit 4;; esac; done < /proc/self/mountinfo; fi',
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
    if (exit === throughLink) {
        return 'a link stands there';
    }
    return exit === mountedIn ? 'something is mounted in it' : `exit ${String(exit)}`;
}

// value: the folders a machine's Machinefile empties, on This Mac `.cache` alone.
export function emptiedOn(owned: boolean): readonly string[] {
    return owned ? [cacheFolder] : rebuilt;
}
