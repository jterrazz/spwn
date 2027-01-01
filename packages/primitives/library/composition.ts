import { bind, bindPlan } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { change, copy, create, edit, list, show, validate } from './contract/library.ts';
import type {
    Filesystem,
    Folder,
    Git,
    Folders as Opens,
    Copies as Placed,
    Record,
} from './contract/ports.ts';
import { add, open, remove, sourcesOf, update } from './contract/sources.ts';
import type { Followers, Following, Judge } from './internal/application/gateway/gateways.ts';
import { Library } from './internal/application/library.ts';
import type { Piece } from './internal/application/piece.ts';
import { titlesOf } from './internal/domain/titles.ts';
import { Doored } from './internal/infrastructure/files/doored.ts';
import { Folders } from './internal/infrastructure/files/folders.ts';
import { Yours } from './internal/infrastructure/files/yours.ts';
import { Copies } from './internal/infrastructure/git/copies.ts';
import { Followed } from './internal/infrastructure/memory/followed.ts';

export { unread } from './contract/library.ts';
export type {
    Copies,
    Filesystem,
    Folder,
    Folders,
    Git,
    Held,
    Kept,
    Laid,
    Listed,
    Record,
} from './contract/ports.ts';
export {
    errExists,
    errInvalid,
    errMeanwhile,
    errNoFile,
    errNoFolder,
    errNoGit,
    errNotExist,
    errTaken,
    ForeignError,
} from './contract/ports.ts';
export { Library } from './internal/application/library.ts';
export { shown, source, tree } from './contract/documents.ts';
export type { Following, Judge, Verdict } from './internal/application/gateway/gateways.ts';
export type { Shown, Tree } from './contract/documents.ts';
export { copy, create, list, show } from './contract/library.ts';
export { add, open } from './contract/sources.ts';
export {
    badName,
    folderForeign,
    folderRefused,
    noFile,
    noSource,
    taken,
    unkept,
} from './contract/modes.ts';
export { unwritten } from './contract/changing.ts';
export { unmade } from './contract/making.ts';
export { kinds } from './internal/domain/kind.ts';

// value: what a program hands the Library: what ships with it; the folder of the project, where it lies and held by
// the door, and the door that opens a folder he names; the record of the sources this Mac follows, which the brick that
// composes the Library keeps; the folders he opens as sources; and git with the folder of the copies.
export type Given = {
    readonly copies: Placed;
    readonly folders: Opens;
    // value: the machines that follow a file of a source, which `sources.remove` says; none is said without it.
    readonly followers?: Followers;
    // value: the machines that follow a file, which a change says; none is said without it.
    readonly following?: Following;
    // value: what reads a Machinefile as a plan does; with none, no file a Machinefile reaches is changed.
    readonly judge?: Judge;
    readonly git: Git;
    readonly open: (path: string) => Promise<Folder>;
    readonly project: Folder;
    readonly root: string;
    readonly shipped: Filesystem;
    readonly sources: Record;
    // value: the human names of what ships, as the store writes them.
    readonly titles?: string;
};

function composed(given: Given): Library {
    return new Library({
        copies: new Copies({
            copies: given.copies,
            git: given.git,
            read: (folder) => new Doored(folder),
        }),
        folders: new Folders(given.folders),
        followed: new Followed(given.sources),
        followers: given.followers,
        following: given.following,
        judge: given.judge,
        shipped: given.shipped,
        titles: given.titles === undefined ? undefined : titlesOf(given.titles),
        yours: new Yours({ files: given.project, open: given.open, root: given.root }),
    });
}

// value: the calls of the Library over the sources it is handed, which the proofs hand fakes.
export function over(library: Library): readonly Handler[] {
    return [
        bind(list, async (context, input) => await library.list(context, input)),
        bind(show, async (context, input) => await library.show(context, input)),
        bindPlan(
            create,
            async (context, input) => await library.new(context, input),
            async (context, input) => await library.making(context, input),
        ),
        bind(copy, async (context, input) => await library.copy(context, input)),
        bind(edit, async (context, input) => await library.edit(context, input)),
        bindPlan(
            change,
            async (context, input) => await library.change(context, input),
            async (context, input) => await library.changing(context, input),
        ),
        bind(validate, async (context, input) => await library.validate(context, input)),
        bind(sourcesOf, async (context) => await library.sources(context)),
        bind(add, async (context, input) => await library.add(context, input)),
        bind(open, async (context, input) => await library.open(context, input)),
        bind(remove, async (context, input) => await library.remove(context, input)),
        bindPlan(
            update,
            async (context, input) => await library.update(context, input),
            async (context, input) => await library.updating(context, input),
        ),
    ];
}

// value: the Library as a program holds it: its calls; the file of an entry, `<kind>/<name>.yaml`, and one file of the
// folder beside it, `<kind>/<name>/`, each read alone through the door, so a link or a second name is refused and never
// read, and what nothing asks for refuses nothing; and the names of every file of one kind, of every source, as
// `library.list` names them. A shared source that cannot be read is handed to `unread` and refuses none of the others;
// asked with no `unread`, it refuses the whole read.
export type Shelved = {
    // value: one file of the folder beside an entry, by its path below that folder, and no other: none when nothing is
    // there; a link, or a file past the most bytes one is read at, is refused by its name.
    readonly beside: (
        context: Context,
        name: string,
        from: string,
    ) => Promise<Uint8Array | undefined>;
    readonly calls: readonly Handler[];
    readonly names: (
        context: Context,
        kind: string,
        unread?: (error: Error) => void,
    ) => Promise<readonly string[]>;
    // value: one file of the Library as a composition shows it, with the files it names, whole.
    readonly piece: (context: Context, name: string) => Promise<Piece>;
    // value: the file of every entry of one kind, by the names `names` gives, each source opened once; `unread` is as there.
    readonly texts: (
        context: Context,
        kind: string,
        unread?: (error: Error) => void,
    ) => Promise<ReadonlyMap<string, Uint8Array>>;
    // value: the file of an entry alone, by its path in its source, and beside it the commit a shared source's record
    // holds, the commit it was read at; none for the owner's files and what ships.
    readonly pinned: (
        context: Context,
        name: string,
    ) => Promise<readonly [files: ReadonlyMap<string, Uint8Array>, commit: string]>;
};

// value: what a list tells of a file it could not read: whoever listens, or the failure itself when nobody does.
function telling(unread?: (error: Error) => void) {
    return (_name: string, error: Error): void => {
        if (unread === undefined) {
            throw error;
        }
        unread(error);
    };
}

// invariant: the one place the Library's adapters meet its contracts; a program lists the brick by calling compose with
// what it is given, once, and knows nothing else of it: its calls and its two reads stand over one Library. The
// Library keeps no record: the sources it follows are kept by the brick that composes it, and every file it reads, his,
// a folder he names or a copy, is read through the door. No file of the Library ever runs: each is read as its bytes.
export function compose(given: Given): Shelved {
    const library = composed(given);
    return {
        beside: async (context, name, from) => await library.beside(context, name, from),
        calls: over(library),
        piece: async (context, name) => await library.piece(context, name),
        pinned: async (context, name) => await library.manifest(context, name),
        texts: async (context, kind, unread) => await library.texts(context, kind, telling(unread)),
        names: async (context, kind, unread) => await library.names(context, kind, telling(unread)),
    };
}
