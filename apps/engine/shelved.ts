import { noFolder, noFile as noSystemFile } from '@spwn/core/engine/system';
import type { Files, Local } from '@spwn/core/engine/system';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureHeld } from '@spwn/core/kernel/failure/failure';
import {
    badName,
    errExists,
    errNoFile,
    errNoFolder,
    errNotExist,
    noFile,
    noSource,
} from '@spwn/primitives/library';
import type { Filesystem, Folder, Listed } from '@spwn/primitives/library';
import { carried } from '@spwn/store';
import { dirname } from 'node:path';

import { absent, inTheWay, is, laid } from './laying.ts';
import { swapped } from './swapped.ts';

// value: the store the program carries, embedded when it was built: the bytes of each file by its path in the store.
export type Carried = ReadonlyMap<string, Uint8Array>;

// value: a file of the Library by its name, as a machine brick reads it: its bytes, and whether a source holds it.
export type Read = (
    context: Context,
    name: string,
) => Promise<readonly [raw: Uint8Array, found: boolean]>;

// value: the files below one folder, opened through the one door when first asked.
export type Opened = () => Promise<Files>;

// invariant: a folder of this computer is opened through the one door when it is first asked, and once; a folder that
// is not there is errNoFolder, and is asked again by the next read.
export function once(files: (root: string) => Promise<Files>, root: string): Opened {
    let opening: Promise<Files> | undefined;
    return async () => {
        opening ??= files(root);
        try {
            return await opening;
        } catch (error) {
            opening = undefined;
            throw is(error, noFolder) ? errNoFolder : error;
        }
    };
}

// value: how a folder made at need is made: none for a folder that must already stand.
type Made = ((context: Context) => Promise<void>) | undefined;

// value: the files below a folder, or none for a folder made at need that is not made yet.
async function reachedOf(files: Opened, made: Made): Promise<Files | undefined> {
    try {
        return await files();
    } catch (error) {
        if (error !== errNoFolder || made === undefined) {
            throw error;
        }
        return undefined;
    }
}

// value: the files below a folder, the folder made first when it is made at need and not made yet.
async function madeOf(context: Context, files: Opened, made: Made): Promise<Files> {
    const opened = await reachedOf(files, made);
    if (opened !== undefined || made === undefined) {
        return opened ?? (await files());
    }
    await made(context);
    return await files();
}

// value: a folder as the Library reaches it, through the door: a file read whole below it, never through a link, and a
// file made only where nothing stands, so a path that holds anything is refused and left as it was. Handed how the
// folder is made, a folder not there is made when a file is first made in it, and only then; until then it reads as
// a folder with nothing in it.
export function held(files: Opened, made?: Made): Folder {
    const reached = async (): Promise<Files | undefined> => await reachedOf(files, made);
    const making = async (context: Context): Promise<Files> => await madeOf(context, files, made);
    return {
        create: async (context, name, data) => {
            const opened = await making(context);
            const folder = dirname(name);
            if (folder !== '.') {
                await opened.make(context, folder);
            }
            try {
                await opened.write(context, name, {
                    data,
                    mode: 0o644,
                    seen: absent,
                });
            } catch (error) {
                if (inTheWay.some((mode) => is(error, mode))) {
                    throw errExists;
                }
                throw error;
            }
        },
        createEntry: async (context, entry) => {
            await laid(context, await making(context), entry);
        },
        list: async (context, folder) => {
            const opened = await reached();
            if (opened === undefined) {
                if (folder === '.' || folder === '') {
                    return [];
                }
                throw errNoFolder;
            }
            try {
                return await opened.list(context, folder);
            } catch (error) {
                throw is(error, noFolder) ? errNoFolder : error;
            }
        },
        read: async (context, name, most) => {
            const opened = await reached();
            if (opened === undefined) {
                throw errNoFile;
            }
            try {
                const read = await opened.read(context, name, most);
                return read.bytes;
            } catch (error) {
                throw is(error, noSystemFile) ? errNoFile : error;
            }
        },
        replace: async (context, name, text) => {
            await swapped(context, await files(), { ...text, name });
        },
    };
}

// value: the words of the system for a path that leads to no folder; any other word is of one that may stand.
const GONE: ReadonlySet<string> = new Set(['ENOENT', 'ENOTDIR']);

// invariant: a folder is gone by the system's own word alone, and any other cause is kept.
const goneOr = (error: unknown): unknown =>
    is(error, noFolder) && GONE.has(failureHeld(error)?.said() ?? '') ? errNoFolder : error;

// invariant: a folder of the owner's is opened for each read or write and let go when it ends, so the disk it is on may
// be ejected, and one that came back is read at once. One that is not there is errNoFolder, here and at each read.
export async function visiting(visited: Local['visited'], root: string): Promise<Folder> {
    const during = async <Value>(use: (folder: Folder) => Promise<Value>): Promise<Value> => {
        try {
            return await visited(root, async (files) => {
                const opened = async (): Promise<Files> => await Promise.resolve(files);
                return await use(held(opened));
            });
        } catch (error) {
            throw goneOr(error);
        }
    };
    await visited(root, async () => {
        await Promise.resolve();
    }).catch((error: unknown) => {
        throw goneOr(error);
    });
    return {
        create: async (context, name, data) => {
            await during(async (folder) => {
                await folder.create(context, name, data);
            });
        },
        createEntry: async (context, entry) => {
            await during(async (folder) => {
                await folder.createEntry(context, entry);
            });
        },
        list: async (context, folder) =>
            await during(async (opened) => await opened.list(context, folder)),
        read: async (context, name, most) =>
            await during(async (folder) => await folder.read(context, name, most)),
        replace: async (context, name, text) => {
            await during(async (folder) => {
                await folder.replace(context, name, text);
            });
        },
    };
}

// invariant: a path of the store is read only as one the program carries: the root, a folder of a kind, or a clean
// path below one, never hidden; any other is no file of the store.
function inStore(path: string): string {
    if (path === '.') {
        return path;
    }
    try {
        carried(path.includes('/') ? path : `${path}/x`);
    } catch {
        throw errNotExist;
    }
    return path;
}

function carries(path: string): boolean {
    try {
        inStore(path);
        return true;
    } catch {
        return false;
    }
}

// value: the names right under a folder of the store, each with whether it is a folder, sorted; none for a folder the
// store does not hold.
function under(store: Carried, folder: string): readonly Listed[] {
    const opens = folder === '.' ? '' : `${folder}/`;
    const named = new Map<string, boolean>();
    for (const path of store.keys()) {
        if (path.startsWith(opens)) {
            const [name = '', ...rest] = path.slice(opens.length).split('/');
            named.set(name, (named.get(name) ?? false) || rest.length > 0);
        }
    }
    return [...named]
        .toSorted(([one], [other]) => Buffer.compare(Buffer.from(one), Buffer.from(other)))
        .map(([name, opened]) => ({ folder: opened, name }));
}

// value: the store's files as the Library reads its first source, from the store the program carries, each path one
// the store carries; none when the program carries no store.
export function shipped(store: Carried | undefined): Filesystem {
    const files = store ?? new Map<string, Uint8Array>();
    const listed = (folder: string): readonly Listed[] => {
        const found = under(files, inStore(folder));
        if (found.length === 0 && folder !== '.') {
            throw errNotExist;
        }
        return found;
    };
    const read = (file: string): Uint8Array => {
        const bytes = files.get(inStore(file));
        if (bytes === undefined) {
            throw errNotExist;
        }
        return bytes;
    };
    const stat = (path: string): 'file' | 'folder' => {
        if (files.has(inStore(path))) {
            return 'file';
        }
        listed(path);
        return 'folder';
    };
    return {
        list: async (_context, folder) =>
            await Promise.resolve(listed(folder).filter((one) => carries(below(folder, one.name)))),
        read: async (_context, file) => await Promise.resolve(read(file)),
        stat: async (_context, path) => await Promise.resolve(stat(path)),
    };
}

function below(folder: string, name: string): string {
    return folder === '.' ? name : `${folder}/${name}`;
}

// invariant: a file of an entry the Library holds as the one file of one of its folders `<folder>`, or a plugin's
// manifest inside its own folder, `plugins/<name>/plugin.yaml`, the entry's file being read first: a name
// the Library does not hold, or that is no name, is no file, and every other failure of the read is said.
export function fileOf(
    files: (context: Context, name: string) => Promise<ReadonlyMap<string, Uint8Array>>,
    ...folders: readonly string[]
): Read {
    return async (context, name) => {
        let entry: ReadonlyMap<string, Uint8Array>;
        try {
            entry = await files(context, name);
        } catch (error) {
            if ([noFile, badName, noSource].some((mode) => is(error, mode))) {
                return [new Uint8Array(), false];
            }
            throw error;
        }
        for (const [file, raw] of entry) {
            const parts = file.split('/');
            if (
                folders.some((folder) => file.startsWith(folder)) &&
                (parts.length === 2 ||
                    (parts.length === 3 && parts[0] === 'plugins' && parts[2] === 'plugin.yaml')) &&
                file.endsWith('.yaml')
            ) {
                return [raw, true];
            }
        }
        return [new Uint8Array(), false];
    };
}
