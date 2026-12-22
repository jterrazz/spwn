import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Doubt } from '../../../contract/documents.ts';
import type { Held, Known, Recipe } from '../../domain/image.ts';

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
    // as any other. Only the name typed asks it, and it changes nothing for a guest proved, or known not to be Spwn's.
    readonly adopt: (context: Context, name: string) => Promise<void>;
    // invariant: it returns once the new copy made beside an image has its name, the one it replaces deleted only then.
    // The copy's record says what is left to do, so a crash at any point is finished by `settle`.
    readonly swap: (context: Context, name: string) => Promise<void>;
    // invariant: it finishes a swap an earlier engine left halfway and says so, and forgets a copy that was never made.
    // A guest under the copy's name that is not proved to be it is refused, with nothing removed.
    readonly settle: (context: Context, name: string) => Promise<boolean>;
    // invariant: it returns once the image's guest and its record are gone, the guest first, so a delete that fails
    // leaves the image known; one whose guest runs is `running`, and never stopped for it. What an interrupted fetch or
    // build left goes too. It answers whether there was anything under the name.
    // A guest that is not proved to be Spwn's is refused, `typed` says its name was typed for a doubt.
    readonly delete: (context: Context, name: string, typed: boolean) => Promise<boolean>;
    // invariant: it refuses what the delete would refuse, as the delete does, and removes nothing. It answers whether
    // anything of Spwn's has the name.
    readonly judged: (context: Context, name: string, typed: boolean) => Promise<boolean>;
    // value: what interrupted builds and updates left, each under the name its way out takes, with the source it was made
    // from; none for one that runs.
    readonly left: (context: Context) => Promise<
        readonly {
            readonly name: string;
            readonly repair: string;
            readonly source: string;
            readonly unproved?: Doubt;
        }[]
    >;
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

// value: the images of the Library, by their Library names, each a file recipes reads as a build of that image.
export type Library = (context: Context) => Promise<readonly string[]>;
