import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Held, Known, Recipe } from '../../domain/image.ts';

// value: where the images of this Mac are held, whatever the technology.
export type Store = {
    // invariant: an image is held when its guest is there and its record says it was fetched; a guest with no record,
    // or a record with no guest, is no image held.
    readonly held: (context: Context, name: string) => Promise<readonly [Held, boolean]>;
    // invariant: it returns once the image is held at that source, fetched by its digest; one held at another source
    // is `occupied` until it is deleted, and one whose guest runs is `running`. A record without a guest holds nothing.
    readonly fetch: (context: Context, image: Known) => Promise<void>;
    // invariant: it returns once the image's guest and its record are gone, the guest first, so a delete that fails
    // leaves the image known; one whose guest runs is `running`, and never stopped for it. What an interrupted fetch or
    // build left goes too. It answers whether there was anything under the name.
    readonly delete: (context: Context, name: string) => Promise<boolean>;
    // value: the images built here that the memory keeps a record of, by name, whether their guest is there or not.
    readonly built: (context: Context) => Promise<ReadonlyMap<string, Held>>;
    // value: the record the memory keeps of an image, whether its guest is there or not and its fetch or its build
    // ended or not.
    readonly recorded: (context: Context, name: string) => Promise<readonly [Held, boolean]>;
    // invariant: it returns once the image is held as its recipe builds it, or else leaves no guest and no record of
    // the build: neither the image nor its build guest. An image held before is `occupied`, and
    // one whose guest runs is `running`.
    readonly build: (context: Context, recipe: Recipe) => Promise<void>;
};

// value: the Machinefiles of the project, read as the Machinefile's own brick reads them: each key a file declares,
// its chain resolved, with the document under it as JSON.
export type Recipes = (context: Context, file: string) => Promise<ReadonlyMap<string, string>>;

// value: the images of the Library, by their Library names, each a file recipes reads as a build of that image.
export type Library = (context: Context) => Promise<readonly string[]>;
