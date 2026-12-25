import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Doubted, Download, Way } from '../../../contract/documents.ts';
import type { Held, Known, Recipe } from '../../domain/image.ts';

// value: a make to judge before it is asked: the image, as a call asks it, the recipe of one that is built, and whether
// one this Mac does not hold is left so.
export type Asked = {
    readonly again: boolean;
    readonly disk?: number | undefined;
    readonly name: string;
    readonly onlyHeld: boolean;
    readonly recipe?: Recipe;
    readonly same: (held: Held) => boolean;
};

// value: what that make would do: whether a person is asked first, whether it finishes a swap left halfway, the guests
// an interrupted make left that it takes away, and whether it makes the image, first or beside the one held, with the
// gigabytes that copy may take and those free, none when they cannot be read.
export type Foretold = {
    readonly asks: boolean;
    readonly clears: readonly string[];
    readonly finishes: boolean;
    readonly held: boolean;
    readonly makes: 'beside' | 'first' | 'none';
    readonly room?: { readonly disk: number; readonly free: number | undefined };
};

// value: what a delete did to the copy downloaded for the image, left out when it had none here.
export type Removed = { readonly download?: Download };

// value: where the images of this Mac are held, whatever the technology.
export type Store = {
    // invariant: an image is held when its guest is there and its record says it was fetched; a guest with no record,
    // or a record with no guest, is no image held.
    readonly held: (context: Context, name: string) => Promise<readonly [Held, boolean]>;
    // invariant: it returns once the image is held at that source, fetched by its digest, under its own name or beside
    // the one it replaces. A name something else holds is refused with nothing fetched. A record without a guest holds
    // nothing.
    readonly fetch: (context: Context, image: Known, beside: boolean) => Promise<void>;
    // invariant: whether the name holds a whole image Spwn made, stopped, that a new copy may replace. It is `running`
    // when it runs, and `noRoom` when this Mac cannot hold a second disk of that many gigabytes, before anything is
    // fetched. False says the name is free, or held by what no copy ever replaces, which the fetch or the build refuses.
    readonly replaces: (
        context: Context,
        name: string,
        disk: number | undefined,
    ) => Promise<boolean>;
    // invariant: the doubtful guest under the name takes an identity of its own, kept with the image, so it is replaced
    // as any other. It changes nothing unless the context holds the name typed for that very guest.
    readonly adopt: (context: Context, name: string) => Promise<void>;
    // invariant: it returns once the new copy made beside an image has its name, the one it replaces deleted only then.
    // The copy's record says what is left to do, so a crash at any point is finished by `settle`.
    readonly swap: (context: Context, name: string) => Promise<void>;
    // invariant: it finishes a swap an earlier engine left halfway and says so, and forgets a copy that was never made.
    // A guest under the copy's name that is not proved to be it is refused, with nothing removed.
    readonly settle: (context: Context, name: string) => Promise<boolean>;
    // invariant: it judges a make in the order the make does, refuses what it refuses, and changes nothing.
    readonly foretold: (context: Context, asked: Asked) => Promise<Foretold>;
    // value: what is held under a name, as `held` reads it, with nothing written; none when nothing is.
    readonly standing: (context: Context, name: string) => Promise<Held | undefined>;
    // invariant: it returns once the image's guest and its record are gone, the guest first, so a delete that fails
    // leaves the image known; one whose guest runs is `running`, and never stopped for it. What an interrupted fetch or
    // build left goes too. It answers what became of the copy downloaded for it,
    // and nothing at all when nothing was under the name.
    // A guest that is not proved to be Spwn's is refused, until the context holds its name typed for that very guest.
    readonly delete: (context: Context, name: string) => Promise<Removed | undefined>;
    // invariant: it refuses what the delete would refuse, as the delete does, and removes nothing. It answers the
    // mark of what has the name now, which the delete holds the word typed for it to, none when nothing of Spwn's has it.
    readonly judged: (context: Context, name: string) => Promise<string | undefined>;
    // value: what interrupted builds and updates left, each under the name its way out takes, with the source it was made
    // from; none for one that runs.
    readonly left: (context: Context) => Promise<
        readonly (Doubted & {
            readonly name: string;
            readonly repair: string;
            readonly source: string;
            readonly way?: Way;
        })[]
    >;
    // value: the guests a fetch or a build of that image made that are still there, each by its name; none once it is
    // whole or all of them went.
    readonly remains: (context: Context, name: string) => Promise<readonly string[]>;
    // invariant: while it runs, the copy made beside an image is one underway, never one left.
    readonly copying: <T>(name: string, act: () => Promise<T>) => Promise<T>;
    // value: the images built here that the memory keeps a record of, by name, whether their guest is there or not.
    readonly built: (context: Context) => Promise<ReadonlyMap<string, Held>>;
    // value: the record the memory keeps of an image, whether its guest is there or not and its fetch or its build
    // ended or not.
    readonly recorded: (context: Context, name: string) => Promise<readonly [Held, boolean]>;
    // invariant: it returns once the image is held as its recipe builds it, or else leaves no guest and no record of
    // the build: neither the image nor its build guest. It is built under its own name or beside the one it replaces.
    readonly build: (context: Context, recipe: Recipe, beside: boolean) => Promise<void>;
};

// value: the Machinefiles of the project, read as the Machinefile's own brick reads them: each key a file declares,
// its chain resolved, with the document under it as JSON.
export type Recipes = (context: Context, file: string) => Promise<ReadonlyMap<string, string>>;

// value: the images of the Library, by their Library names, each a file recipes reads as a build of that image; a
// source that cannot be read is handed to `unread` and refuses none of the others.
export type Library = (
    context: Context,
    unread: (error: Error) => void,
) => Promise<readonly string[]>;
