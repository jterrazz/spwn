import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { copy, create, edit, list, show, validate } from './contract/library.ts';
import type { Filesystem, Folder, Git, Copies as Placed, Record } from './contract/ports.ts';
import { add, remove, sourcesOf, update } from './contract/sources.ts';
import { Library } from './internal/application/library.ts';
import { Doored } from './internal/infrastructure/files/doored.ts';
import { Yours } from './internal/infrastructure/files/yours.ts';
import { Copies } from './internal/infrastructure/git/copies.ts';
import { Followed } from './internal/infrastructure/memory/followed.ts';

export type {
    Copies,
    Filesystem,
    Folder,
    Git,
    Held,
    Kept,
    Listed,
    Record,
} from './contract/ports.ts';
export {
    errExists,
    errInvalid,
    errNoFile,
    errNoFolder,
    errNotExist,
    errTaken,
} from './contract/ports.ts';
export { Library } from './internal/application/library.ts';

// value: what a program hands the Library: what ships with it; the folder of the project, where it lies and held by
// the door, and the door that opens a folder he names; the record of the sources this Mac follows, which the brick that
// composes the Library keeps; and git with the folder of the copies.
export type Given = {
    readonly copies: Placed;
    readonly git: Git;
    readonly open: (path: string) => Promise<Folder>;
    readonly project: Folder;
    readonly root: string;
    readonly shipped: Filesystem;
    readonly sources: Record;
};

function composed(given: Given): Library {
    return new Library({
        copies: new Copies({
            copies: given.copies,
            git: given.git,
            read: (folder) => new Doored(folder),
        }),
        followed: new Followed(given.sources),
        shipped: given.shipped,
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
        bind(update, async (context, input) => await library.update(context, input)),
    ];
}

// invariant: the one place the Library's adapters meet its contracts; a program lists the brick by calling compose with
// what it is given, and knows nothing else of it. The Library keeps no record: the sources it follows are kept by the
// brick that composes it, and every file it reads, his, a folder he names or a copy, is read through the door. No file
// of the Library ever runs: each is read as its bytes.
export function compose(given: Given): readonly Handler[] {
    return over(composed(given));
}

// invariant: the one read of an entry as a tree, which a brick that takes an entry that is a folder is handed: its file,
// `<kind>/<name>.yaml`, and every file of the folder beside it, `<kind>/<name>/`, by its path in the source, each read
// through the door, so a link or a second name is refused and never read. It fails as `library.show` does.
export function files(
    given: Given,
): (context: Context, name: string) => Promise<ReadonlyMap<string, Uint8Array>> {
    const library = composed(given);
    return async (context, name) => await library.files(context, name);
}

// value: the names of every file of one kind, of every source, as `library.list` names them.
export function names(
    given: Given,
): (context: Context, kind: string) => Promise<readonly string[]> {
    const library = composed(given);
    return async (context, kind) => {
        const tree = await library.list(context, { kind, source: '' });
        return tree.sources.flatMap((source) =>
            source.kinds.flatMap((listed) => listed.files.map((file) => file.name)),
        );
    };
}
