import type { Folder } from './gateway.ts';

// value: the name of a folder of the disk, as its owner reads it there.
export const named = (path: string): string => path.slice(path.lastIndexOf('/') + 1) || path;

// invariant: a folder is titled by its name on the disk; the one the engine gave it is for a command alone.
export const titleOf = ({ name, own, path }: Folder): string =>
    own ? 'Your folder' : path === undefined ? name : named(path);

// value: the home of the person, which their own files lie below, in the first hidden folder on the way.
function homeOf(folders: readonly Folder[]): string | undefined {
    const own = folders.find((one) => one.own)?.path ?? '';
    return /^(?<home>\/.+?)\/\./u.exec(own)?.groups?.home;
}

/** A path as a person reads it: from `~` when it is below their home, and whole anywhere else. */
export function shortOf(path: string, folders: readonly Folder[]): string {
    const home = homeOf(folders);
    return home !== undefined && path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}
