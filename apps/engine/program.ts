import type { Besides, Following, Grounds as Grounded } from '@spwn/core';
import { sources as sourcesOf } from '@spwn/core/engine/engine';
import {
    operationsStore,
    readBack,
    stored,
    storedOperation,
} from '@spwn/core/engine/engine/contract/operations';
import { git as gitOf } from '@spwn/core/engine/system';
import type { Files, Judge, Local } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { marshal } from '@spwn/core/kernel/call/json';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failureOf } from '@spwn/core/kernel/failure/failure';
import { open } from '@spwn/core/kernel/record/record';
import type { Store } from '@spwn/core/kernel/record/record';
import { compose as composeJournal, store as journalStore, show } from '@spwn/primitives/journal';
import type { Journal } from '@spwn/primitives/journal';
import {
    badName,
    compose as composeLibrary,
    kinds,
    list,
    noFile,
    noSource,
    show as showFile,
} from '@spwn/primitives/library';
import type { Folder } from '@spwn/primitives/library';
import { carried, titles } from '@spwn/store';
import { join } from 'node:path';

import { copiesFor, pinnedOf } from './copied.ts';
import { deferred } from './deferred.ts';
import type { Kept } from './deferred.ts';
import type { Keep } from './ended.ts';
import { recordOf } from './followed.ts';
import { libraryPage } from './library.ts';
import { journalPage } from './lists.ts';
import { lookoutOn } from './looked.ts';
import { foldersFor } from './opened.ts';
import { fileOf, held, once, shipped, visiting } from './shelved.ts';
import type { Carried } from './shelved.ts';

// invariant: git is searched for in `/usr/bin` alone, a folder root owns, on a Mac as on Linux, never on a PATH of the
// environment, so no variable chooses which git runs. The one other git is Homebrew's by its full path, on a Mac whose
// own is only the stand-in for Apple's developer tools (`chosen`).
const searchedFor = '/usr/bin';

export function gitSearched(_platform: NodeJS.Platform): string {
    return searchedFor;
}

// value: where the Library and the journal of the program stand, as the composition root hands them: the clock the
// journal reads; the folder of the project; the folder of the program's data, which holds the copies in `sources/`;
// the folders git is searched for in and the home it runs with; the store the program carries, embedded when it was built, none for a program
// that carries none; the programs of this computer, run through the one door; and the files below a folder, through
// the same door.
export type Grounds = {
    // value: the folders of the data of every channel of the program, none of which is opened as a source.
    readonly channels?: readonly string[] | undefined;
    readonly clock: () => Date;
    readonly data: string;
    readonly files: (root: string) => Promise<Files>;
    readonly home: string;
    // value: how a folder the owner opens is judged at each read; none refuses every folder.
    readonly judged?: Judge | undefined;
    readonly path: string;
    readonly programs: Runner;
    readonly project: string;
    readonly store?: Carried | undefined;
    readonly visited: Local['visited'];
    readonly yours?: undefined | Yours;
};

// value: the folder the owner's own files of the Library are kept in when it is not his project's, and how it is made
// when a file of his is first made there.
export type Yours = {
    readonly at: string;
    readonly made: (context: Context) => Promise<void>;
};

// value: what the core's composition hands the program once its memory has a shelf, of all it gives its parts: the
// shelf of the memory, which refuses every read and write until the engine opened it, and what says that a read changed.
type Handed = Parameters<NonNullable<Grounded['beside']>>[0];
type Judged = Parameters<NonNullable<Grounded['beside']>>[2];
type Given = Partial<Pick<Handed, 'aged'>> & Pick<Handed, 'shelf'>;

// value: what the program adds beside the core, once given its shelf, each of the core's `Besides` handed: the calls
// of the journal and of the Library, and the readers the machine bricks are handed: a plugin's file and
// the names of every plugin, a Machinefile or an image of the Library and the names of its images, and a file the store
// keeps for a plugin.
export type Beside = { readonly [Each in keyof Besides]-?: NonNullable<Besides[Each]> };

// value: the program as its composition root holds it: what it adds beside the core, the store of the journal the
// engine keeps, and what the engine hands the journal for every act that ended.
export type Program = {
    readonly beside: (given: Given, following?: Following, judge?: Judged) => Beside;
    // value: what tells the reads of the Library that the files of the owner, or of a folder he opened, changed.
    readonly folders: NonNullable<Grounded['folders']>;
    readonly keep: Keep;
    readonly lists: NonNullable<Grounded['lists']>;
    // value: the memory's store of the operations, which reads none and keeps none before the memory is given.
    readonly operations: Kept;
    readonly stores: readonly Store[];
};

// value: the folder of the store a plugin keeps its files in, by the name the Library gives it: `@spwn/<name>`, the
// source the store the program carries is, or its bare name; none for a plugin of another source.
function folderOf(plugin: string): string | undefined {
    if (!plugin.includes('/')) {
        return plugin;
    }
    return /^@spwn\/(?<name>[^/]+)$/u.exec(plugin)?.groups?.name;
}

// value: one file of the folder beside a plugin of the Library, by its path below that folder, and no other.
type Alone = (context: Context, name: string, from: string) => Promise<Uint8Array | undefined>;

// invariant: a file the store keeps for a plugin is read only by a path the store carries, below the plugin's own
// folder, from the store the program carries, as the bytes it holds. A file of a plugin of any other source, or one
// the store does not hold for a plugin of the owner's own, is read from the folder beside the plugin's file in that
// source, `plugins/<name>/`, alone (`beside`), at the commit its source's record holds, through the door: by its exact
// path, so a path that climbs names no file. One neither holds is none, and the plugin that takes it is refused before
// anything is consented to; a link, a file others may write or one too large to read is refused by its name.
function storeFile(store: Carried | undefined, beside: Alone): Beside['file'] {
    return async (context, plugin, from) => {
        const folder = folderOf(plugin);
        const kept =
            folder === undefined ? undefined : store?.get(carried(`plugins/${folder}/${from}`));
        if (kept !== undefined || plugin.startsWith('@spwn/')) {
            return kept;
        }
        try {
            return await beside(context, plugin, from);
        } catch (error) {
            const code = failureOf(error)?.mode.code;
            if ([badName, noFile, noSource].some((mode) => mode.code === code)) {
                return;
            }
            throw error;
        }
    };
}

// value: a folder of the program's own opened once, when it is first asked for, and refused there when it cannot be.
function openingBy(files: Grounds['files']) {
    return async (path: string): Promise<Folder> => {
        const opened = once(files, path);
        await opened();
        return held(opened);
    };
}

// invariant: whoever watches the journal hears each line, whoever kept it, once it can be read and never before.
function heardOn(journal: Journal, aged: Given['aged']): Journal {
    return {
        ...journal,
        keep: async (...ended) => {
            await journal.keep(...ended);
            aged?.(show.name);
        },
    };
}

// invariant: the program composes the journal and the Library beside the core, once each, never in it: the Library is
// handed every folder through the one door, his project, a folder he names or opens and each copy of a shared source under the
// folder of the program's data, git as the door's typed program, the store it carries and the record of the sources the
// engine keeps, since the Library keeps none. The journal is composed on the shelf of the memory, and the engine hands
// it every act that ended; before the memory is given, it keeps nothing.
export function program(grounds: Grounds): Program {
    let journal: Journal | undefined;
    let operations: Kept | undefined;
    let sources: ReturnType<typeof sourcesOf> | undefined;
    const { judged, store } = grounds;
    const opening = openingBy(grounds.files);
    const folders = foldersFor(grounds);
    const root = grounds.yours?.at ?? (grounds.project === '' ? '.' : grounds.project);
    const lookout = lookedAt(judged, root, async (context) => (await sources?.list(context)) ?? []);
    return {
        beside: (given, following, judge) => {
            journal = heardOn(composeJournal(given.shelf, grounds.clock), given.aged);
            operations = keptOn(given.shelf);
            const copies = grounds.data === '' ? '' : join(grounds.data, 'sources');
            sources = sourcesOf(given.shelf);
            const library = composeLibrary({
                copies: { at: copies, open: opening },
                folders,
                followers: followersBy(following),
                ...(following && { following }),
                git: gitFor(grounds, copies),
                open: async (path) => await visiting(grounds.visited, path),
                ...(judge && { judge }),
                project: held(once(grounds.files, root), grounds.yours?.made),
                root,
                shipped: shipped(store),
                sources: recordOf(sources, folders),
                titles,
            });
            const manifest = async (context: Context, name: string) => {
                const [files] = await library.pinned(context, name);
                return files;
            };
            return {
                calls: [...journal.calls, ...library.calls],
                journal: { keep: journal.keep, lines: journal.runs },
                file: storeFile(store, library.beside),
                images: async (context, unread) => await library.names(context, 'image', unread),
                library: pinnedOf(library.pinned, 'machinefiles/', 'images/'),
                manifests: async (context, unread) =>
                    await library.texts(context, 'plugin', unread),
                pack: fileOf(manifest, 'packs/'),
                piece: library.piece,
                plugin: fileOf(manifest, 'plugins/'),
                plugins: async (context, unread) => await library.names(context, 'plugin', unread),
            };
        },
        folders: new Map(lookout && reads.map((read) => [read, lookout.follow] as const)),
        keep: async (context, name, ended, detail) => {
            await journal?.keep(context, name, ended, detail);
        },
        lists: [libraryPage, journalPage],
        operations: deferred(() => operations),
        stores: [journalStore, operationsStore],
    };
}

// value: the reads that show the files of a folder of this Mac.
const reads = [list.name, showFile.name, 'machinefile.show'];

// value: what looks at the folders of files a read shows, the owner's and those he opened, when folders can be judged.
function lookedAt(
    judge: Grounds['judged'],
    root: string,
    kept: (context: Context) => Promise<readonly object[]>,
): ReturnType<typeof lookoutOn> | undefined {
    const at = async (context: Context): Promise<readonly string[]> => {
        const sources = await kept(context);
        const roots = [
            root,
            ...sources.flatMap((one) => ('path' in one ? [String(one.path)] : [])),
        ];
        return roots.flatMap((one) => kinds.map(({ folder }) => join(one, folder)));
    };
    return judge && lookoutOn({ at, judge });
}

// value: the machines that follow a file of one source.
function followersBy(following: Following | undefined) {
    return async (context: Context, source: string): Promise<readonly string[]> => {
        const all = (await following?.(context)) ?? [];
        return all.flatMap(({ file, machine }) =>
            file.startsWith(`@${source}/`) ? [machine] : [],
        );
    };
}

// value: git over the copies of the sources with an address, whose locks are opened with the first copy.
function gitFor(grounds: Grounds, copies: string): ReturnType<typeof copiesFor> {
    const locks = once(grounds.files, copies);
    const git = gitOf(grounds.programs, grounds.path, grounds.home, {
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
    });
    return copiesFor(git);
}

// invariant: the operations an engine registers are kept on the shelf of the memory, one document per operation by its
// id, written whole as the registry hands it; a row that reads no more is passed over.
function keptOn(shelf: Given['shelf']): Kept {
    const book = open(operationsStore, storedOperation, shelf);
    const at = background();
    return {
        all: async () => {
            const [entries] = await book.list(at);
            return entries.map((entry) => readBack(entry.document));
        },
        drop: async (id) => {
            await book.delete(at, id);
        },
        put: async (one) => {
            const written = marshal({ kind: storedOperation.kind, ...stored(one) });
            await book.put(at, one.id, encoded.encode(written));
        },
    };
}

const encoded = new TextEncoder();
