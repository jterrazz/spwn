import { sources as sourcesOf, errTaken as engineTaken } from '@spwn/core/engine/engine';
import type { Sources } from '@spwn/core/engine/engine';
import {
    changed,
    git as gitOf,
    link,
    noFile as noSystemFile,
    noFolder,
    notAFile,
    twoNames,
} from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf } from '@spwn/core/kernel/failure/failure';
import type { Mode } from '@spwn/core/kernel/failure/mode';
import type { Shelf, Store } from '@spwn/core/kernel/record/record';
import { compose as composeJournal, store as journalStore } from '@spwn/primitives/journal';
import type { Journal } from '@spwn/primitives/journal';
import {
    badName,
    compose as composeLibrary,
    errExists,
    errNoFile,
    errNoFolder,
    errNotExist,
    errTaken,
    noFile,
    noSource,
} from '@spwn/primitives/library';
import type { Filesystem, Folder, Kept, Listed, Record } from '@spwn/primitives/library';
import { carried } from '@spwn/store';
import { dirname, join } from 'node:path';

import type { Keep } from './ended.ts';

// value: the most bytes of one file of the store a plugin's setting takes.
const mostOfAFile = 1_048_576;

// value: the most bytes of one file the Library reads of the store.
const mostOfTheStore = 16_777_216;

// value: where the Library and the journal of the program stand, as the composition root hands them: the clock the
// journal reads; the folder of the project; the folder of the program's data, which holds the copies in `sources/`;
// the PATH and the home git runs with; the folder of the store's files, none for a program that carries none; the
// programs of this computer, run through the one door; and the files below a folder, through the same door.
export type Grounds = {
    readonly clock: () => Date;
    readonly data: string;
    readonly files: (root: string) => Promise<Files>;
    readonly home: string;
    readonly path: string;
    readonly programs: Runner;
    readonly project: string;
    readonly store?: string | undefined;
};

// value: what the engine's composition hands the program once its memory has a shelf: the shelf of the memory, which
// refuses every read and write until the engine opened it.
export type Given = { readonly shelf: Shelf };

// value: a file of the Library by its name, as a brick of a space reads it: its bytes, and whether a source holds it.
export type Read = (context: Context, name: string) => Promise<readonly [raw: Uint8Array, found: boolean]>;

// value: what the program adds beside the core, once given its shelf: the calls of the journal and of the Library, the
// store of the journal, and the readers of the Library and of the store that the bricks of the Machine space are
// handed: a plugin's file and the names of every plugin, a Machinefile of the Library, and a file the store keeps for a
// plugin.
export type Beside = {
    readonly calls: readonly Handler[];
    readonly file: (context: Context, plugin: string, from: string) => Promise<Uint8Array | undefined>;
    readonly machinefile: Read;
    readonly plugin: Read;
    readonly plugins: (context: Context) => Promise<readonly string[]>;
    readonly stores: readonly Store[];
};

// value: the program as its composition root holds it: what it adds beside the core, and what the engine hands the
// journal for every act that ended.
export type Program = {
    readonly beside: (given: Given) => Beside;
    readonly keep: Keep;
};

function is(error: unknown, mode: Mode): boolean {
    return failureOf(error)?.mode.code === mode.code;
}

// value: a folder as the Library reaches it, through the door: a file read whole below it, never through a link, and a
// file made only where nothing stands, so a path that holds anything is refused and left as it was.
function held(files: () => Promise<Files>): Folder {
    return {
        create: async (context, name, data) => {
            const opened = await files();
            const folder = dirname(name);
            if (folder !== '.') {
                await opened.make(context, folder);
            }
            try {
                await opened.write(context, name, { data, mode: 0o644, seen: { sum: '', there: false } });
            } catch (error) {
                if ([changed, link, notAFile, twoNames].some((mode) => is(error, mode))) {
                    throw errExists;
                }
                throw error;
            }
        },
        list: async (context, folder) => {
            try {
                return await (await files()).list(context, folder);
            } catch (error) {
                throw is(error, noFolder) ? errNoFolder : error;
            }
        },
        read: async (context, name, most) => {
            try {
                return (await (await files()).read(context, name, most)).bytes;
            } catch (error) {
                throw is(error, noSystemFile) ? errNoFile : error;
            }
        },
    };
}

// invariant: a folder of this computer is opened through the one door when it is first asked, and once.
function once(files: Grounds['files'], root: string): () => Promise<Files> {
    let opened: Promise<Files> | undefined;
    return async () => {
        opened ??= files(root);
        try {
            return await opened;
        } catch (error) {
            opened = undefined;
            throw is(error, noFolder) ? errNoFolder : error;
        }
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

// value: the store's files as the Library reads its first source, through the door below the store's folder, with no
// link followed; none when the program carries no store.
function shipped(files: (() => Promise<Files>) | undefined): Filesystem {
    const nothing = async (): Promise<never> => await Promise.reject(errNotExist);
    if (files === undefined) {
        return {
            list: async (_context, folder) => (folder === '.' ? [] : await nothing()),
            read: nothing,
            stat: async (_context, path) => (path === '.' ? 'folder' : await nothing()),
        };
    }
    const listed = async (context: Context, folder: string): Promise<readonly string[]> => {
        try {
            return await (await files()).list(context, inStore(folder));
        } catch (error) {
            if (is(error, noFolder) || is(error, noSystemFile) || is(error, notAFile)) {
                throw errNotExist;
            }
            throw error;
        }
    };
    const read = async (context: Context, file: string): Promise<Uint8Array> => {
        try {
            return (await (await files()).read(context, inStore(file), mostOfTheStore)).bytes;
        } catch (error) {
            if (is(error, noSystemFile) || is(error, noFolder)) {
                throw errNotExist;
            }
            throw error;
        }
    };
    const stat: Filesystem['stat'] = async (context, path) => {
        try {
            await listed(context, path);
            return 'folder';
        } catch (error) {
            if (error !== errNotExist) {
                throw error;
            }
        }
        await read(context, path);
        return 'file';
    };
    return {
        list: async (context, folder) => {
            const names = await listed(context, folder);
            const kept = names.filter((name) => {
                try {
                    inStore(folder === '.' ? name : `${folder}/${name}`);
                    return true;
                } catch {
                    return false;
                }
            });
            const each: Listed[] = [];
            for (const name of kept) {
                const path = folder === '.' ? name : `${folder}/${name}`;
                each.push({ folder: (await stat(context, path)) === 'folder', name });
            }
            return each;
        },
        read,
        stat,
    };
}

// value: the sources the engine keeps, as the Library reads them.
function kept(sources: Sources): Record {
    const read = (one: { readonly address: string; readonly commit: string; readonly folder?: string | undefined; readonly name: string }): Kept => ({
        address: one.address,
        commit: one.commit,
        folder: one.folder ?? '',
        name: one.name,
    });
    return {
        follow: async (context, source) => {
            try {
                await sources.follow(context, {
                    address: source.address,
                    commit: source.commit,
                    name: source.name,
                    ...(source.folder === '' ? {} : { folder: source.folder }),
                });
            } catch (error) {
                throw error === engineTaken ? errTaken : error;
            }
        },
        forget: async (context, name) => {
            await sources.forget(context, name);
        },
        get: async (context, name) => {
            const [one, found] = await sources.get(context, name);
            return one === undefined ? [{ address: '', commit: '', folder: '', name: '' }, found] : [read(one), found];
        },
        list: async (context) => (await sources.list(context)).map(read),
    };
}

// invariant: a file of an entry the Library holds as the one file of its folder `<folder>`: a name the Library does
// not hold, or that is no name, is no file, and every other failure of the read is said.
function one(
    files: (context: Context, name: string) => Promise<ReadonlyMap<string, Uint8Array>>,
    folder: string,
): Read {
    return async (context, name) => {
        let entry: ReadonlyMap<string, Uint8Array>;
        try {
            entry = await files(context, name);
        } catch (error) {
            if (is(error, noFile) || is(error, badName) || is(error, noSource)) {
                return [new Uint8Array(), false];
            }
            throw error;
        }
        for (const [file, raw] of entry) {
            if (file.startsWith(folder) && file.split('/').length === 2 && file.endsWith('.yaml')) {
                return [raw, true];
            }
        }
        return [new Uint8Array(), false];
    };
}

// invariant: the program composes the journal and the Library beside the core, once each, never in it: the Library is
// handed every folder through the one door, his project, a folder he names and each copy of a shared source under the
// folder of the program's data, git as the door's typed program, the store's files and the record of the sources the
// engine keeps, since the Library keeps none. A file the store keeps for a plugin is read only by a path the store
// carries, below the plugin's own folder, through the door with no link followed. The journal is composed on the
// shelf of the memory, and the engine hands it every act that ended; before the memory is given, it keeps nothing.
export function program(grounds: Grounds): Program {
    let journal: Journal | undefined;
    const store = grounds.store === undefined ? undefined : once(grounds.files, grounds.store);
    return {
        beside: (given) => {
            journal = composeJournal(given.shelf, grounds.clock);
            const copies = grounds.data === '' ? '' : join(grounds.data, 'sources');
            const root = grounds.project === '' ? '.' : grounds.project;
            const copiesDoor = once(grounds.files, copies);
            const opening = async (path: string): Promise<Folder> => {
                const opened = once(grounds.files, path);
                await opened();
                return held(opened);
            };
            const library = composeLibrary({
                copies: { at: copies, open: opening },
                git: gitOf(grounds.programs, grounds.path, grounds.home, {
                    at: copies,
                    locks: {
                        read: async (context, name, most) => await (await copiesDoor()).read(context, name, most),
                        remove: async (context, name, seen) => {
                            await (await copiesDoor()).remove(context, name, seen);
                        },
                    },
                }),
                open: opening,
                project: held(once(grounds.files, root)),
                root,
                shipped: shipped(store),
                sources: kept(sourcesOf(given.shelf)),
            });
            return {
                calls: [...journal.calls, ...library.calls],
                file: async (context, plugin, from) => {
                    if (store === undefined) {
                        return undefined;
                    }
                    const path = carried(`plugins/${plugin}/${from}`);
                    try {
                        return (await (await store()).read(context, path, mostOfAFile)).bytes;
                    } catch (error) {
                        if (is(error, noSystemFile) || is(error, noFolder)) {
                            return undefined;
                        }
                        throw error;
                    }
                },
                machinefile: one(library.files, 'machinefiles/'),
                plugin: one(library.files, 'plugins/'),
                plugins: async (context) => await library.names(context, 'plugin'),
                stores: [journalStore],
            };
        },
        keep: async (context, name, ended) => {
            await journal?.keep(context, name, ended);
        },
    };
}
