import { Key, phaseImage } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { bind } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { marshal } from '../../kernel/call/json.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { open as opened } from '../../kernel/record/record.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import { current } from '../hypervisor/contract/hypervisor.ts';
import type { Hypervisor } from '../hypervisor/contract/hypervisor.ts';
import { build, list, remove, show, update } from './contract/images.ts';
import { noRecipe } from './contract/modes.ts';
import type { Library, Recipes as Read, Store } from './internal/application/gateway/store.ts';
import { Images } from './internal/application/images.ts';
import { fetched, key, read } from './internal/domain/image.ts';
import { candidates, reclaim } from './internal/infrastructure/own/reclaim.ts';
import { document, store as kept } from './internal/infrastructure/own/record.ts';
import { Images as Own } from './internal/infrastructure/own/store.ts';
import type { Builds } from './internal/infrastructure/own/store.ts';

export type { Builds } from './internal/infrastructure/own/store.ts';

// value: the store of the images the engine fetched or built, kept in its memory.
export const store = kept;

// value: the names of the images this build fetches from a third party by digest, never builds: an update of one of
// them is a fetch alone, which the engine's lock table narrows out of its turn (plan amendment 160).
export const pinned: readonly string[] = fetched.map((one) => one.name);

// value: the guest an image of the Library is built in, which the engine's lock table holds while it is built.
export { buildGuestOf } from './internal/domain/image.ts';

export function over(
    images: Store,
    recipes: Read | undefined,
    library?: Library,
): readonly Handler[] {
    const known = new Images({
        known: fetched,
        store: images,
        ...(library === undefined ? {} : { library }),
        ...(recipes === undefined ? {} : { recipes }),
    });
    return [
        bind(list, async (context, input) => await known.list(context, input)),
        bind(show, async (context, input) => await known.show(context, input)),
        bind(update, async (context, input) => await known.update(context, input)),
        bind(build, async (context, input) => await known.build(context, input)),
        bind(remove, async (context, input) => await known.delete(context, input)),
    ];
}

// value: what an image is built from: the Machinefiles read reads, and the images of the Library images names, each
// built from its file as read reads it.
export type Recipes = { readonly images?: Library | undefined; readonly read: Read };

// value: the images the engine fetches and builds itself, as guests of the hypervisor open answers, each known by its
// record kept on shelf. An image is built in a guest the builds make Spwn's, from the recipes the program reads.
export function own(given: {
    readonly builds: Builds;
    readonly clock: () => Date;
    readonly open: (context: Context) => Promise<Hypervisor>;
    readonly recipes: Recipes | undefined;
    readonly shelf: Shelf;
}): readonly Handler[] {
    const images = new Own({
        book: opened(kept, document, given.shelf),
        builds: given.builds,
        clock: given.clock,
        open: given.open,
    });
    return over(images, given.recipes?.read, given.recipes?.images);
}

// invariant: what an image bakes is installed by the plugins key alone, handed exactly the list `vm.image.bake` says:
// nothing else is taken back, and a list with no key to install it is refused, never skipped.
async function baked(
    context: Context,
    machine: Machine,
    wanted: string,
    installs: Key,
): ReturnType<NonNullable<Key['prepare']>> {
    const none = { removes: [], steps: [] };
    if (wanted === '' || wanted.trim() === 'null') {
        return none;
    }
    const vm = read(wanted);
    if (vm.image.bake.length === 0) {
        return none;
    }
    if (installs.prepare === undefined) {
        throw noRecipe.of('vm.image.bake: no key installs a plugin here');
    }
    return await installs.prepare(context, machine, marshal(vm.image.bake), []);
}

// value: the key `vm` of a Machinefile, which this brick gives: the words of it a build reads, `vm.image.from`, the
// base an image starts from, and `vm.image.bake`, the plugins baked into it. It is planned in the image phase alone,
// which `images build` carries out on its build guest: an apply never reaches it. The plugins it bakes are installed
// by the key that installs plugins, handed here as installs, through that key's own path, its record and its
// refusals; a document of `vm` this brick does not read is refused, by the plan and by a validation alike.
export function keyOf(installs: Key): Key {
    return new Key({
        accepts: (wanted) => {
            let refused: Error | undefined;
            try {
                read(wanted);
            } catch (error) {
                refused =
                    error instanceof Error ? error : new Error('the document under vm is unread');
            }
            return refused;
        },
        name: key,
        phase: phaseImage,
        plan: async (context, machine, wanted) => {
            const prepared = await baked(context, machine, wanted, installs);
            return prepared.steps;
        },
        prepare: async (context, machine, wanted) =>
            await baked(context, machine, wanted, installs),
    });
}

// value: whether a machine made from the image of that name is locked down before it reaches the network, as this
// build declares the image, or, for an image built here, as its record says the system it runs, read from the memory
// on shelf; an image this build neither fetches nor built declares none.
export function locks(shelf: Shelf): (context: Context, name: string) => Promise<boolean> {
    const images = new Images({
        known: fetched,
        store: new Own({
            book: opened(kept, document, shelf),
            builds: {},
            clock: () => new Date(0),
            open: async () =>
                await Promise.reject(new Error('the lockdown of an image reads no hypervisor')),
        }),
    });
    return async (context, name) => await images.locks(context, name);
}

// invariant: only a fetched system image with its own matching record and local guest can be reclaimed.
export function reclaimable(given: Parameters<typeof own>[0]) {
    const book = opened(kept, document, given.shelf);
    return {
        // invariant: even a fetch or build without a completion time already owns its guest name.
        claims: async (context: Context): Promise<ReadonlySet<string>> => {
            const [entries, damaged] = await book.list(context);
            if (damaged.length > 0 || entries.some((entry) => entry.key !== entry.document.name)) {
                throw new Error('The image inventory is damaged.');
            }
            return new Set(entries.map((entry) => entry.key));
        },
        candidates: async (context: Context) =>
            await candidates(context, book, await given.open(context), pinned),
        free: async (context: Context, image: Parameters<typeof reclaim>[3]) => {
            await reclaim(context, book, await given.open(context), image);
        },
    };
}

// invariant: a completed record matching a local guest is the only source a rebuild can clone.
export function forRebuild(shelf: Shelf, open: (context: Context) => Promise<Hypervisor>) {
    const book = opened(kept, document, shelf);
    return {
        holds: async (context: Context, name: string) => {
            const [record] = await book.get(context, name);
            if (
                !record ||
                record.name !== name ||
                record.fetched.trim() === '' ||
                record.guest === undefined ||
                record.guest.trim() === ''
            ) {
                return '';
            }
            if (
                record.machinefile !== undefined &&
                (record.system === undefined ||
                    record.recipe === undefined ||
                    pinned.includes(name))
            ) {
                return '';
            }
            const guest = await current(await open(context), context, name, record.guest);
            return guest?.running === false ? record.guest : '';
        },
        imageNames: async (context: Context) => {
            const [rows, damaged] = await book.list(context);
            return [...damaged, ...rows.flatMap((row) => [row.key, row.document.name])];
        },
    };
}
