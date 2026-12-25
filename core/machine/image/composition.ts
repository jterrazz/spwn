import { Key, phaseImage } from '../../extension/key.ts';
import type { Machine } from '../../extension/machine.ts';
import { bind, bindPlan } from '../../kernel/call/call.ts';
import type { Handler } from '../../kernel/call/call.ts';
import { marshal } from '../../kernel/call/json.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { asksPerson } from '../../kernel/confirmation/known.ts';
import { open as opened } from '../../kernel/record/record.ts';
import type { Shelf } from '../../kernel/record/record.ts';
import type { Hypervisor } from '../hypervisor/contract/hypervisor.ts';
import { build, list, remove, show, update } from './contract/images.ts';
import { noRecipe } from './contract/modes.ts';
import { downloadedBy } from './internal/application/downloaded.ts';
import type { Library, Recipes as Read, Store } from './internal/application/gateway/store.ts';
import { Images } from './internal/application/images.ts';
import { madeFrom } from './internal/application/made.ts';
import type { Inventory } from './internal/application/made.ts';
import { sizedBy } from './internal/application/sized.ts';
import { fetched, key, nextGuestOf, read } from './internal/domain/image.ts';
import { finished, remainsOf, strangersOf } from './internal/infrastructure/own/halves.ts';
import type { Remains } from './internal/infrastructure/own/interrupted.ts';
import { buildsLeft, settled } from './internal/infrastructure/own/interrupted.ts';
import { buildsEnded, fetchesLeft } from './internal/infrastructure/own/orphans.ts';
import {
    downloadSaid,
    downloadsOf,
    pulledAll,
    pulledFreed,
    pulledLeft,
    sourceFreed,
} from './internal/infrastructure/own/pulls.ts';
import { candidates, reclaim } from './internal/infrastructure/own/reclaim.ts';
import { document, store as kept } from './internal/infrastructure/own/record.ts';
import { Images as Own } from './internal/infrastructure/own/store.ts';
import type { Builds } from './internal/infrastructure/own/store.ts';
import { takenBy } from './internal/infrastructure/own/taken.ts';

export type { Builds } from './internal/infrastructure/own/store.ts';

// value: the store of the images the engine fetched or built, kept in its memory.
export const store = kept;

// value: the names of the images this build fetches from a third party by digest, never builds: an update of one of
// them is a fetch alone, which the engine's lock table narrows out of its turn.
export const pinned: readonly string[] = fetched.map((one) => one.name);

// value: the guest an image of the Library is built in, which the engine's lock table holds while it is built.
export { buildGuestOf } from './internal/domain/image.ts';

// value: what an engine alone knows of the builds it runs, shared by its image calls and by what settles a build left.
export { underway } from './internal/infrastructure/own/interrupted.ts';

// value: the guest a new copy of an image is made in beside the one it replaces, which the lock table holds meanwhile.
export { nextGuestOf } from './internal/domain/image.ts';

export function over(
    images: Store,
    recipes: Read | undefined,
    library?: Library,
    {
        going = async () => await Promise.resolve(''),
        machines = madeFrom(),
    }: {
        readonly going?: (context: Context, name: string) => Promise<string>;
        readonly machines?: ReturnType<typeof madeFrom>;
    } = {},
): readonly Handler[] {
    const known = new Images({
        known: fetched,
        store: images,
        ...(library === undefined ? {} : { library }),
        ...(recipes === undefined ? {} : { recipes }),
    });
    return [
        bind(list, async (context, input) => {
            const { images: listed } = await known.list(context, input);
            return { images: await machines(context, listed) };
        }),
        bind(show, async (context, input) => {
            const shown = await known.show(context, input);
            const [named] = await machines(context, [shown]);
            return named ?? shown;
        }),
        bindPlan(
            update,
            async (context, input) => await known.update(context, input),
            async (context, input) => await known.updating(context, input),
        ),
        bindPlan(
            build,
            async (context, input) => await known.build(context, input),
            async (context, input) => await known.building(context, input),
        ),
        bind(
            remove,
            async (context, input) => await known.delete(context, input),
            async (context, input) => {
                const seen = asksPerson(context) ? await known.judged(context, input) : '';
                return { now: await going(context, input.image), seen };
            },
        ),
    ];
}

// value: what an image is built from: the Machinefiles read reads, and the images of the Library images names, each
// built from its file as read reads it.
export type Recipes = { readonly images?: Library | undefined; readonly read: Read };

// value: the machines of this Mac with the image each was made from, as their records on the shelf say; none unhanded.
function inventoried({ inventory, shelf }: Pick<Parameters<typeof own>[0], 'inventory' | 'shelf'>) {
    return inventory && (async (context: Context) => await inventory(shelf, context));
}

// value: the images the engine fetches and builds itself, as guests of the hypervisor open answers, each known by its
// record kept on shelf. An image is built in a guest the builds make Spwn's, from the recipes the program reads.
export function own(given: {
    readonly builds: Builds;
    readonly clock: () => Date;
    // value: the machines of this Mac by their records, read to say which was made from which image.
    readonly inventory?: Inventory;
    readonly open: (context: Context) => Promise<Hypervisor>;
    readonly recipes: Recipes | undefined;
    readonly shelf: Shelf;
}): readonly Handler[] {
    const using = {
        book: opened(kept, document, given.shelf),
        machines: inventoried(given),
        open: given.open,
    };
    const images = new Own({ ...using, builds: given.builds, clock: given.clock });
    const machines = madeFrom(given.inventory, given.shelf);
    const sized = sizedBy(takenBy(given.open));
    const leaving = { ...given.builds, ...using };
    const downloaded = downloadedBy(
        async (context, names) => await downloadsOf(context, leaving, names),
    );
    return over(images, given.recipes?.read, given.recipes?.images, {
        going: async (context, name) => await downloadSaid(context, leaving, name),
        machines: async (context, listed) =>
            await downloaded(context, await sized(context, await machines(context, listed))),
    });
}

// value: the system of an image by its name: the one this build fetches it for, or else the one its record says, empty
// for an image this Mac does not hold.
function systemOn(shelf: Shelf): (context: Context, name: string) => Promise<string> {
    return async (context, name) => {
        const pin = fetched.find((one) => one.name === name);
        if (pin !== undefined) {
            return pin.system;
        }
        const [record, found] = await opened(kept, document, shelf).get(context, name);
        return found ? (record?.system ?? '') : '';
    };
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

function told(shelf: Shelf): Images {
    return new Images({
        known: fetched,
        store: new Own({
            book: opened(kept, document, shelf),
            builds: {},
            clock: () => new Date(0),
            open: async () =>
                await Promise.reject(new Error('the lockdown of an image reads no hypervisor')),
        }),
    });
}

type Knows = (context: Context, name: string) => Promise<boolean>;

// value: whether a machine made from that image is locked down before it reaches the network, as this build declares
// it or its record on shelf says the system it runs. An image Spwn neither fetched nor built declares none.
export function locks(shelf: Shelf): Knows {
    const images = told(shelf);
    return async (context, name) => await images.locks(context, name);
}

// value: whether Spwn fetched or built the image of that name, so knows how its login was set.
export function knows(shelf: Shelf): Knows {
    const images = told(shelf);
    return async (context, name) => await images.knows(context, name);
}

// value: what is known of an image by its name: the two above, and the system it runs.
export function knowing(shelf: Shelf) {
    return { knows: knows(shelf), locks: locks(shelf), system: systemOn(shelf) };
}

// value: what needs its owner, among what was left.
function urgent(all: readonly Remains[]) {
    return all.filter((one) => one.urgent).map(({ repair, says }) => ({ repair, says }));
}

// invariant: only a fetched system image with its own matching record and local guest can be reclaimed.
export function reclaimable(given: Parameters<typeof own>[0]) {
    const book = opened(kept, document, given.shelf);
    const leaving = { ...given.builds, book, machines: inventoried(given), open: given.open };
    const left = async (context: Context) => {
        const all = [
            ...(await fetchesLeft(context, leaving)),
            ...(await buildsLeft(context, leaving)),
            ...(await remainsOf(context, leaving)),
        ];
        return urgent(all);
    };
    // value: what the doctor is told besides: it asked the hypervisor for its guests already.
    const all = async (context: Context) => [
        ...(await left(context)),
        ...urgent(await strangersOf(context, leaving)),
    ];
    const settle = async (context: Context, tell: (said: string) => void) => {
        await buildsEnded(context, leaving, tell);
        const halves = await finished(context, leaving, tell);
        return (await settled(context, leaving, tell)) && halves;
    };
    // value: every image fetched, those that nothing here uses any more, and what frees the ones Spwn fetched.
    const pulls = {
        all: async (context: Context) => await pulledAll(context, leaving),
        free: async (context: Context, sources: readonly string[]) =>
            await pulledFreed(context, leaving, sources),
        list: async (context: Context) => await pulledLeft(context, leaving),
    };
    return {
        // invariant: even a fetch or build without a completion time already owns its guest name.
        claims: async (context: Context): Promise<ReadonlySet<string>> => {
            const [entries, damaged] = await book.list(context);
            const misnamed = entries.some(
                ({ document: { name }, key: at }) => at !== name && at !== nextGuestOf(name),
            );
            if (damaged.length > 0 || misnamed) {
                throw new Error('The image inventory is damaged.');
            }
            return new Set(entries.map((entry) => entry.key));
        },
        candidates: async (context: Context) =>
            await candidates(context, book, await given.open(context), pinned),
        left,
        // value: what the engine asks of the images as it opens, as its doctor is asked, and of what it fetched.
        opening: { left: all, pulls, settle },
        pulls,
        settle,
        free: async (context: Context, image: Parameters<typeof reclaim>[3]) => {
            const [record] = await book.get(context, image.name);
            await reclaim(context, book, await given.open(context), image);
            await (record && sourceFreed(context, leaving, record));
        },
    };
}
