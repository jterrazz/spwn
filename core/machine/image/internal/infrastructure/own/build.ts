import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor, System } from '../../../../hypervisor/contract/hypervisor.ts';
import { unpinned as guestUnpinned, taken } from '../../../../hypervisor/contract/modes.ts';
import { buildFailed, unpinned } from '../../../contract/modes.ts';
import type { Recipe } from '../../domain/image.ts';
import { withdraw } from './reclaim.ts';
import { stamped, written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { attempt, is, joined, refused, uncancelled } from './undo.ts';

// value: what a build is handed, every part of it: the record that says Spwn made the build guest, written and taken
// back, the image phase of its Machinefile, and the login its base gave, locked.
export type Handed = {
    readonly bake: (context: Context, guest: string, machinefile: string) => Promise<void>;
    readonly mark: (context: Context, guest: string, base: string) => Promise<void>;
    readonly seal: (context: Context, guest: string, system: System) => Promise<void>;
    readonly unmark: (context: Context, guest: string) => Promise<void>;
};

// value: one build under way: the recipe, the hypervisor it runs on and the guest of that name it finds, the book of
// the records, the clock, what it is handed, whether an image of its name was held before, and the context it runs in.
export type Building = {
    readonly book: Book<ImageRecord>;
    readonly clock: () => Date;
    readonly context: Context;
    readonly found: (context: Context, name: string) => Promise<Guest | undefined>;
    readonly handed: Handed;
    readonly heldBefore: boolean;
    readonly opened: Hypervisor;
    readonly recipe: Recipe;
};

// value: the image of the build and its record taken back, the guest first.
async function unmade(building: Building, undo: Context, why: unknown): Promise<unknown> {
    const { book, opened, recipe } = building;
    let said = why;
    if ((await building.found(undo, recipe.name)) !== undefined) {
        said = joined(said, await attempt(opened.delete(undo, recipe.name)));
    }
    return joined(said, await attempt(book.delete(undo, recipe.name)));
}

// value: the build guest stopped and deleted where it stands, and what its delete threw.
async function dropped(building: Building, undo: Context, guest: string): Promise<unknown> {
    const { opened } = building;
    let thrown: unknown;
    if ((await building.found(undo, guest)) !== undefined) {
        await attempt(opened.stop(undo, guest));
        thrown = await attempt(opened.delete(undo, guest));
    }
    return thrown;
}

// invariant: a build that fails at a step leaves no image of its making, no build guest and no record of either: a
// guest is deleted before its record, so a build guest that could not be deleted keeps its record; a build guest whose
// own name was taken is not the build's, and is left where it stands. A base the hypervisor refuses as unpinned is the
// image's `unpinned`; any other cause is `buildFailed`, naming the step.
async function undone(
    building: Building,
    failed: { readonly cause: unknown; readonly imaged: boolean; readonly step: string },
): Promise<unknown> {
    const { cause, imaged, step } = failed;
    const { context, handed, recipe } = building;
    const undo = uncancelled(context);
    const guest = recipe.guest();
    let why: unknown = is(cause, guestUnpinned)
        ? unpinned.because(`${recipe.machinefile}: ${recipe.base}`, cause)
        : buildFailed.because(`${recipe.name}: ${step}`, cause);
    if (imaged) {
        why = await unmade(building, undo, why);
    }
    if (!is(cause, taken) || from(cause).subject !== guest) {
        const gone = await dropped(building, undo, guest);
        if (gone !== undefined) {
            return joined(why, gone);
        }
    }
    return joined(why, await attempt(handed.unmark(undo, guest)));
}

// value: one step of a build, which undoes the build and throws when it fails.
async function stepped(
    building: Building,
    step: string,
    act: () => Promise<void>,
    imaged = false,
): Promise<void> {
    const cause = await attempt(act());
    if (cause !== undefined) {
        throw await undone(building, { cause, imaged, step });
    }
}

// invariant: the build guest is fetched from the base by its digest, boots behind the Mac, never onto the network, has
// the image phase of the Machinefile run there and the login its base gave locked as its system asks, and is stopped.
// Its operation tells two steps: `fetch <image>` while its base is pulled, measured by the percent the pull prints,
// as a fetch of a pinned image is (LA-L8 F6), then `build <image>`, with no measure.
async function baked(building: Building): Promise<System> {
    const { context, handed, opened, recipe } = building;
    const guest = recipe.guest();
    const progress = progressOf(context);
    let system: System = 'linux';
    progress.step(`fetch ${recipe.name}`);
    await stepped(building, `fetching the base ${recipe.base}`, async () => {
        ({ system } = await opened.fetch(context, guest, recipe.base));
    });
    progress.step(`build ${recipe.name}`);
    await stepped(building, 'starting the build guest', async () => {
        await opened.start(context, guest, { lockdown: undefined, network: 'behind', shares: [] });
    });
    await stepped(building, `the image phase of ${recipe.machinefile}`, async () => {
        await handed.bake(context, guest, recipe.machinefile);
    });
    await stepped(building, 'locking the login its base gave the build guest', async () => {
        await handed.seal(context, guest, system);
    });
    await stepped(building, 'stopping the build guest', async () => {
        await opened.stop(context, guest);
    });
    return system;
}

// invariant: only once the build guest is stopped is the image held before deleted, the record of the new one written
// with no time, the image made from the build guest, the build guest deleted, then its record, and only then is the
// image given its time.
export async function build(building: Building): Promise<void> {
    const { book, clock, context, handed, opened, recipe } = building;
    const guest = recipe.guest();
    const system = await baked(building);
    if (building.heldBefore) {
        await stepped(building, 'deleting the image held before', async () => {
            await withdraw(context, book, recipe.name);
            const thrown = await attempt(opened.delete(context, recipe.name));
            if (thrown !== undefined) {
                throw refused(recipe.name, thrown);
            }
        });
    }
    await stepped(building, 'writing the record of the image', async () => {
        await book.amend(context, recipe.name, () =>
            written({
                fetched: '',
                machinefile: recipe.machinefile,
                name: recipe.name,
                recipe: recipe.digest,
                source: recipe.base,
            }),
        );
    });
    let made: System = system;
    await stepped(
        building,
        'making the image from the build guest',
        async () => {
            ({ system: made } = await opened.create(context, recipe.name, guest));
        },
        true,
    );
    const identity = await identityOf(opened, context, recipe.name, true);
    await stepped(
        building,
        'deleting the build guest',
        async () => {
            await opened.delete(context, guest);
        },
        true,
    );
    await stepped(
        building,
        'taking back the record of the build guest',
        async () => {
            await handed.unmark(context, guest);
        },
        true,
    );
    await book.amend(context, recipe.name, (was) =>
        written({
            ...(was ?? { name: recipe.name, source: recipe.base }),
            fetched: stamped(clock()),
            guest: identity,
            system: made,
        }),
    );
}
