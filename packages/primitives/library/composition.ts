import { bind, bindPlan } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { copy, create, edit, list, show, validate } from './contract/library.ts';
import type { Clone, Filesystem, Folder, Git, Copies as Placed, Record } from './contract/ports.ts';
import { add, remove, sourcesOf, update } from './contract/sources.ts';
import { Library } from './internal/application/library.ts';
import { titlesOf } from './internal/domain/titles.ts';
import { Doored } from './internal/infrastructure/files/doored.ts';
import { Yours } from './internal/infrastructure/files/yours.ts';
import { Clones } from './internal/infrastructure/git/clones.ts';
import { Copies } from './internal/infrastructure/git/copies.ts';
import { Followed } from './internal/infrastructure/memory/followed.ts';

export { unread } from './contract/library.ts';
export type {
    Clone,
    Copies,
    Entry,
    Filesystem,
    Folder,
    Git,
    Held,
    Kept,
    Laid,
    Listed,
    Record,
} from './contract/ports.ts';
export {
    errExists,
    errForeign,
    errInvalid,
    errNoFile,
    errNoFolder,
    errNoGit,
    errNotExist,
    errTaken,
} from './contract/ports.ts';
export { Library } from './internal/application/library.ts';
export { shown, source, tree } from './contract/documents.ts';
export type { Shown, Tree } from './contract/documents.ts';
export { copy, create, list, show } from './contract/library.ts';
export { add } from './contract/sources.ts';
export { badName, noFile, noSource } from './contract/modes.ts';

// value: what a program hands the Library: what ships with it; the folder of the project, where it lies and held by
// the door, and the door that opens a folder he names; the record of the sources this Mac follows, which the brick that
// composes the Library keeps; and git with the folder of the copies.
export type Given = {
    readonly clone: Clone;
    readonly copies: Placed;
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
        clones: new Clones(given.clone),
        copies: new Copies({
            copies: given.copies,
            git: given.git,
            read: (folder) => new Doored(folder),
        }),
        followed: new Followed(given.sources),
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
        bind(create, async (context, input) => await library.new(context, input)),
        bind(copy, async (context, input) => await library.copy(context, input)),
        bind(edit, async (context, input) => await library.edit(context, input)),
        bind(validate, async (context, input) => await library.validate(context, input)),
        bind(sourcesOf, async (context) => await library.sources(context)),
        bind(add, async (context, input) => await library.add(context, input)),
        bind(remove, async (context, input) => await library.remove(context, input)),
        bindPlan(
            update,
            async (context, input) => await library.update(context, input),
            async (context, input) => await library.updating(context, input),
        ),
    ];
}

// value: the Library as a program holds it: its calls; the one read of an entry as a tree, which a brick that takes an
// entry that is a folder is handed: its file, `<kind>/<name>.yaml`, and every file of the folder beside it,
// `<kind>/<name>/`, by its path in the source, each read through the door, so a link or a second name is refused and
// never read, failing as `library.show` does; and the names of every file of one kind, of every source, as
// `library.list` names them. A shared source that cannot be read is handed to `unread` and refuses none of the others;
// asked with no `unread`, it refuses the whole read.
export type Shelved = {
    readonly calls: readonly Handler[];
    readonly files: (context: Context, name: string) => Promise<ReadonlyMap<string, Uint8Array>>;
    readonly names: (
        context: Context,
        kind: string,
        unread?: (error: Error) => void,
    ) => Promise<readonly string[]>;
    // value: the file of every entry of one kind, by the names `names` gives, each source opened once; `unread` is as there.
    readonly texts: (
        context: Context,
        kind: string,
        unread?: (error: Error) => void,
    ) => Promise<ReadonlyMap<string, Uint8Array>>;
    // value: the read of `files`, and beside it the commit a shared source's record holds, the commit its files were
    // read at, and where that source comes from; none for the owner's files and what ships.
    readonly pinned: (
        context: Context,
        name: string,
    ) => Promise<readonly [files: ReadonlyMap<string, Uint8Array>, commit: string, origin: string]>;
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
        calls: over(library),
        files: async (context, name) => {
            const [files] = await library.files(context, name);
            return files;
        },
        pinned: async (context, name) => await library.files(context, name),
        texts: async (context, kind, unread) => await library.texts(context, kind, telling(unread)),
        names: async (context, kind, unread) => {
            const tree = await library.list(context, { kind, source: '' }, telling(unread));
            return tree.sources.flatMap((source) =>
                source.kinds.flatMap((listed) => listed.files.map((file) => file.name)),
            );
        },
    };
}
