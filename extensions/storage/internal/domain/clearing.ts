import { cacheFolder, rebuilt } from '../../contract/acts.ts';
import { emptyUnused, look, tell } from './using.ts';

// value: how a clearing ends when a link stands at the folder or on its way: nothing was removed.
export const throughLink = 3;

// value: how a clearing ends when a disk or another folder is mounted at the folder or inside it: nothing was removed.
export const mountedIn = 4;

// value: how it ends when a program came to use the folder while it was emptied, and made another in its place.
export const keptAside = 5;

// value: what clears one folder below a home, as a shell reads it: `$1` the home, `$2` the folder from it.
// invariant: it walks down from the home one part at a time and stops at a link, so nothing outside the folder is
// reached; a folder with a mount in it is left whole where the system lists its mounts, since one of the same disk looks
// like any folder to `find`, and elsewhere `-xdev` keeps to the disk of the folder; a folder not there is cleared; and it
// ends well only once the folder is gone, whatever the tool that removed it answered.
const reach = [
    'cd -- "$1" || exit 1',
    'at=$2',
    `while [ "$at" != "\${at#*/}" ]; do one=\${at%%/*}; at=\${at#*/}; [ ! -L "$one" ] || exit 3; [ -e "$one" ] || exit 0; cd -- "./$one" || exit 1; done`,
    '[ ! -L "$at" ] || exit 3',
    '[ -e "$at" ] || exit 0',
    'here=$(pwd -P) || exit 1',
    `here="\${here%/}/$at"`,
    'if [ -r /proc/self/mountinfo ]; then while read -r a b c d on e; do case "$on" in "$here"|"$here"/*) exit 4;; esac; done < /proc/self/mountinfo; fi',
];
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
    return run([...reach, ...look, ...emptyUnused], home, folder);
}

// value: the look alone, which removes nothing.
export function looking(home: string, folder: string): readonly string[] {
    return run([...reach, ...look, tell], home, folder);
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
    if (exit === keptAside) {
        return 'a program used it meanwhile';
    }
    return exit === mountedIn ? 'something is mounted in it' : `exit ${String(exit)}`;
}

// value: the folders a machine's Machinefile empties, on This Mac `.cache` alone.
export function emptiedOn(owned: boolean): readonly string[] {
    return owned ? [cacheFolder] : rebuilt;
}
