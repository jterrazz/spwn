import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { review, verified } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor, Receipt, System } from '../../../../hypervisor/contract/hypervisor.ts';
import { unpinned as guestUnpinned } from '../../../../hypervisor/contract/modes.ts';
import { imagePath } from '../../../../machinefile/contract/machinefile.ts';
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
    readonly handed: Handed;
    readonly heldBefore: boolean;
    readonly opened: Hypervisor;
    readonly recipe: Recipe;
};

// value: the original guest and image stay open until the build has finished or rollback is complete.
type Active = Building & {
    guest?: Receipt;
    image?: Receipt;
    recorded: boolean;
    removed: boolean;
    unmarked?: boolean;
};

async function unmade(building: Active, undo: Context, why: unknown): Promise<unknown> {
    const { book, image, opened, recipe } = building;
    let said = why;
    if (image) {
        const left = await attempt(opened.delete(undo, recipe.name, image));
        if (left !== undefined) {
            said = buildFailed.because(
                `${recipe.name}: check the image guest manually`,
                joined(why, left),
            );
        }
    }
    return joined(said, await attempt(book.delete(undo, recipe.name)));
}

async function dropped(building: Active, undo: Context): Promise<void> {
    const { guest, opened, recipe } = building;
    const name = recipe.guest();
    if (!guest || building.removed) {
        return;
    }
    const standing = await verified(opened, undo, name, { receipt: guest });
    if (standing.running) {
        await opened.stop(undo, name, guest);
    }
    await opened.delete(undo, name, guest);
}

// invariant: the provisional record alone authorizes no guest removal. A proved build guest that could
// not be removed keeps its record. A guest already removed is never sought again during rollback.
async function undone(
    building: Active,
    failed: { readonly cause: unknown; readonly step: string },
): Promise<unknown> {
    const { cause, step } = failed;
    const { context, handed, recipe } = building;
    const undo = uncancelled(context);
    const guest = recipe.guest();
    let why: unknown = is(cause, guestUnpinned)
        ? unpinned.because(`${imagePath(recipe.machinefile)}: ${recipe.base}`, cause)
        : buildFailed.because(`${recipe.name}: ${step}`, cause);
    if (building.recorded) {
        why = await unmade(building, undo, why);
    }
    const gone = await attempt(dropped(building, undo));
    if (gone !== undefined) {
        return buildFailed.because(
            `${recipe.name}: ${guest} may still be running. Its record was kept for manual recovery`,
            joined(why, gone),
        );
    }
    return building.unmarked === true
        ? why
        : joined(why, await attempt(handed.unmark(undo, guest)));
}

// value: one step of a build, which undoes the build and throws when it fails.
async function stepped(building: Active, step: string, act: () => Promise<void>): Promise<void> {
    const cause = await attempt(act());
    if (cause !== undefined) {
        throw await undone(building, { cause, step });
    }
}

// invariant: the build guest is fetched from the base by its digest, boots behind the Mac, never onto the network, has
// the image phase of the Machinefile run there and the login its base gave locked as its system asks, and is stopped.
// Its operation tells two steps: `fetch <image>` while its base is pulled, measured by the percent the pull prints,
// as a fetch of a pinned image is (LA-L8 F6), then `build <image>`, with no measure.
async function baked(building: Active): Promise<System> {
    const { context, handed, opened, recipe } = building;
    const guest = recipe.guest();
    const progress = progressOf(context);
    let system: System = 'linux';
    progress.step(`fetch ${recipe.name}`);
    await stepped(building, `fetching the base ${recipe.base}`, async () => {
        const made = await opened.fetch(context, guest, recipe.base, 'image');
        if (!made.receipt) {
            throw review(guest);
        }
        building.guest = made.receipt;
        ({ system } = made);
    });
    progress.step(`build ${recipe.name}`);
    await stepped(building, 'starting the build guest', async () => {
        const { guest: receipt } = building;
        if (!receipt) {
            throw review(guest);
        }
        await opened.start(context, guest, {
            lockdown: undefined,
            network: 'behind',
            receipt,
            shares: [],
        });
    });
    await stepped(building, `the image phase of ${recipe.machinefile}`, async () => {
        await handed.bake(context, guest, recipe.machinefile);
    });
    await stepped(building, 'locking the login its base gave the build guest', async () => {
        await handed.seal(context, guest, system);
    });
    await stepped(building, 'stopping the build guest', async () => {
        await opened.stop(context, guest, building.guest);
    });
    return system;
}

// invariant: only once the build guest is stopped is the image held before deleted, the record of the new one written
// with no time, the image made from the build guest, the build guest deleted, then its record, and only then is the
// image given its time.
async function complete(building: Active): Promise<void> {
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
    building.recorded = true;
    let made: System = system;
    await stepped(building, 'making the image from the build guest', async () => {
        const created = await opened.create(context, recipe.name, guest, 'image');
        if (!created.receipt) {
            throw review(recipe.name);
        }
        building.image = created.receipt;
        made = created.system;
    });
    await stepped(building, 'deleting the build guest', async () => {
        await opened.delete(context, guest, building.guest);
        building.removed = true;
    });
    await stepped(building, 'taking back the record of the build guest', async () => {
        await confirmed(building);
        await handed.unmark(context, guest);
        building.unmarked = true;
    });
    await stepped(building, 'completing the image record', async () => {
        await confirmed(building);
        await book.amend(context, recipe.name, (was) =>
            written({
                ...(was ?? { name: recipe.name, source: recipe.base }),
                fetched: stamped(clock()),
                system: made,
            }),
        );
    });
}

async function confirmed({ opened, context, recipe, image }: Active): Promise<void> {
    if (!image) {
        throw review(recipe.name);
    }
    await verified(opened, context, recipe.name, { receipt: image, running: false });
}

export async function build(given: Building): Promise<void> {
    const building: Active = { ...given, recorded: false, removed: false };
    try {
        await complete(building);
    } finally {
        await Promise.all([building.guest?.release(), building.image?.release()]);
    }
}
