import { sources as sourcesOf } from '@spwn/core/engine/engine';
import { git as gitOf, noFile, noFolder } from '@spwn/core/engine/system';
import type { Files } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Shelf, Store } from '@spwn/core/kernel/record/record';
import { compose as composeJournal, store as journalStore } from '@spwn/primitives/journal';
import type { Journal } from '@spwn/primitives/journal';
import { compose as composeLibrary } from '@spwn/primitives/library';
import type { Folder } from '@spwn/primitives/library';
import { carried } from '@spwn/store';
import { join } from 'node:path';

import type { Keep } from './ended.ts';
import { fileOf, held, is, once, recordOf, shipped } from './shelved.ts';
import type { Opened, Read } from './shelved.ts';

export type { Read } from './shelved.ts';

// value: the most bytes of one file of the store a plugin's setting takes.
const mostOfAFile = 1_048_576;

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

// value: what the program adds beside the core, once given its shelf: the calls of the journal and of the Library, the
// store of the journal, and the readers of the Library and of the store that the bricks of the Machine space are
// handed: a plugin's file and the names of every plugin, a Machinefile of the Library, and a file the store keeps for a
// plugin.
export type Beside = {
    readonly calls: readonly Handler[];
    readonly file: (
        context: Context,
        plugin: string,
        from: string,
    ) => Promise<Uint8Array | undefined>;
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

// invariant: a file the store keeps for a plugin is read only by a path the store carries, below the plugin's own
// folder, through the door with no link followed, as the bytes it holds; one the store does not hold is none.
function storeFile(store: Opened | undefined): Beside['file'] {
    return async (context, plugin, from) => {
        const path = carried(`plugins/${plugin}/${from}`);
        if (store === undefined) {
            return;
        }
        const opened = await store();
        try {
            const read = await opened.read(context, path, mostOfAFile);
            return read.bytes;
        } catch (error) {
            if (is(error, noFile) || is(error, noFolder)) {
                return;
            }
            throw error;
        }
    };
}

// invariant: the program composes the journal and the Library beside the core, once each, never in it: the Library is
// handed every folder through the one door, his project, a folder he names and each copy of a shared source under the
// folder of the program's data, git as the door's typed program, the store's files and the record of the sources the
// engine keeps, since the Library keeps none. The journal is composed on the shelf of the memory, and the engine hands
// it every act that ended; before the memory is given, it keeps nothing.
export function program(grounds: Grounds): Program {
    let journal: Journal | undefined;
    const store = grounds.store === undefined ? undefined : once(grounds.files, grounds.store);
    const opening = async (path: string): Promise<Folder> => {
        const opened = once(grounds.files, path);
        await opened();
        return held(opened);
    };
    return {
        beside: (given) => {
            journal = composeJournal(given.shelf, grounds.clock);
            const copies = grounds.data === '' ? '' : join(grounds.data, 'sources');
            const root = grounds.project === '' ? '.' : grounds.project;
            const locks = once(grounds.files, copies);
            const library = composeLibrary({
                copies: { at: copies, open: opening },
                git: gitOf(grounds.programs, grounds.path, grounds.home, {
                    at: copies,
                    locks: {
                        read: async (context, name, most) => {
                            const opened = await locks();
                            return await opened.read(context, name, most);
                        },
                        remove: async (context, name, seen) => {
                            const opened = await locks();
                            await opened.remove(context, name, seen);
                        },
                    },
                }),
                open: opening,
                project: held(once(grounds.files, root)),
                root,
                shipped: shipped(store),
                sources: recordOf(sourcesOf(given.shelf)),
            });
            return {
                calls: [...journal.calls, ...library.calls],
                file: storeFile(store),
                machinefile: fileOf(library.files, 'machinefiles/'),
                plugin: fileOf(library.files, 'plugins/'),
                plugins: async (context) => await library.names(context, 'plugin'),
                stores: [journalStore],
            };
        },
        keep: async (context, name, ended) => {
            await journal?.keep(context, name, ended);
        },
    };
}
