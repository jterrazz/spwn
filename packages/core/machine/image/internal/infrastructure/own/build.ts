import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { linux, review, verified } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor, Receipt, System } from '../../../../hypervisor/contract/hypervisor.ts';
import { imagePath } from '../../../../machinefile/contract/machinefile.ts';
import { buildFailed } from '../../../contract/modes.ts';
import type { Recipe } from '../../domain/image.ts';
import type { Underway } from './interrupted.ts';
import { reserve, stamped, written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { uncancelled } from './undo.ts';
import { stepped } from './undoing.ts';
import type { Active } from './undoing.ts';

// value: a build whose record still stands: its guest, the base it was made from, and the identity kept once it was made.
export type Unfinished = {
    readonly base: string;
    readonly guest: string;
    readonly identity: string;
};

// value: what a build is handed, every part of it: the record that says Spwn made the build guest, written and taken
// back, the wait for its first answer, the image phase of its Machinefile, and the login its base gave, locked.
export type Handed = {
    readonly awake: (context: Context, guest: string) => Promise<void>;
    // value: whose a guest is by the records of the machines: one an image is built in, any other machine, or none.
    readonly holds?: (context: Context, guest: string) => Promise<'build' | 'machine' | undefined>;
    readonly bake: (context: Context, guest: string, machinefile: string) => Promise<void>;
    readonly mark: (context: Context, guest: string, base: string) => Promise<void>;
    // value: the refusal of `mark`, with nothing written; `clears` says the guest an interrupted build left goes first.
    readonly markable?: (context: Context, guest: string, clears: boolean) => Promise<void>;
    // value: the public login of the base tried in a guest made from the image, which answers only when it is refused.
    readonly readBack: (context: Context, guest: string) => Promise<void>;
    readonly seal: (context: Context, guest: string, system: System) => Promise<void>;
    readonly unmark: (context: Context, guest: string) => Promise<void>;
    // value: the identity of the guest made, kept with its record; the builds whose record stands, and what this engine
    // alone knows of them.
    readonly prove?: (context: Context, guest: string, identity: string) => Promise<void>;
    readonly underway?: Underway;
    readonly unfinished?: (context: Context) => Promise<readonly Unfinished[]>;
};

// value: one build under way: the guest its image is made in, under its own name or beside the one it replaces, the
// recipe, the hypervisor it runs on, the book of the records, the clock, what it is handed, and the context it runs in.
export type Building = {
    readonly at: string;
    readonly book: Book<ImageRecord>;
    readonly clock: () => Date;
    readonly context: Context;
    readonly handed: Handed;
    readonly opened: Hypervisor;
    readonly recipe: Recipe;
};

function handedAll(builds: Partial<Handed>): Handed | undefined {
    const { awake, bake, mark, readBack, seal, unmark } = builds;
    return awake && bake && mark && readBack && seal && unmark
        ? { ...builds, awake, bake, mark, readBack, seal, unmark }
        : undefined;
}

export function whole(builds: Partial<Handed>, { name }: Recipe): Handed {
    const handed = handedAll(builds);
    if (handed === undefined) {
        throw buildFailed.of(`${name}: this engine is handed no way to build an image`);
    }
    return handed;
}

// value: the guest of the build started behind the Mac, never onto the network, and waited for until it answers.
async function booted(building: Active, what: string): Promise<void> {
    const { context, handed, opened, recipe } = building;
    const guest = recipe.guest();
    await stepped(building, `starting ${what}`, async () => {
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
    await stepped(building, `waiting for ${what} to answer`, async () => {
        await handed.awake(context, guest);
    });
}

async function dropGuest(building: Active, what: string): Promise<void> {
    const { context, opened, recipe } = building;
    await stepped(building, `deleting ${what}`, async () => {
        await opened.delete(uncancelled(context), recipe.guest(), building.guest);
        building.removed = true;
    });
}

// invariant: what a guest said before its stop proves nothing of its disk, which the stop cuts, so an image of Linux is
// whole only once a guest made from it, as a machine is, was started and refused the public password itself. That guest
// takes the name and the record of the build guest, so whatever cuts the build, the same acts take it away; its record
// proves no guest between the two. Any other answer fails the build, and takes the image away.
async function provedClosed(building: Active): Promise<void> {
    const { at, context, handed, opened, recipe } = building;
    const guest = recipe.guest();
    const what = 'a guest made from the image';
    await stepped(building, `making ${what}`, async () => {
        await handed.prove?.(context, guest, '');
        const first = building.guest;
        building.guest = undefined;
        await first?.release();
        const made = await opened.create(context, guest, at, 'image');
        if (!made.receipt) {
            throw review(guest);
        }
        building.guest = made.receipt;
        building.removed = false;
        await handed.prove?.(context, guest, made.receipt.identity);
    });
    await booted(building, what);
    await stepped(
        building,
        `reading back that the public password is refused in ${what}`,
        async () => {
            await handed.readBack(context, guest);
        },
    );
    await stepped(building, `stopping ${what}`, async () => {
        await opened.stop(uncancelled(context), guest, building.guest);
    });
    await dropGuest(building, what);
}

// invariant: the build guest is fetched from the base by its digest, boots behind the Mac, never onto the network, is
// waited for until it answers, has the image phase of the Machinefile run there and the login its base gave locked as
// its system asks, and is stopped.
// Its stop runs to its end once asked, as the delete after it does: neither may be asked a guest twice, so one cut half
// way could not be undone. Its operation tells two steps: `fetch <image>` while its base is pulled, measured by the percent the pull prints,
// as a fetch of a pinned image is, then `build <image>`, with no measure.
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
        await handed.prove?.(context, guest, made.receipt.identity);
    });
    progress.step(`build ${recipe.name}`);
    await booted(building, 'the build guest');
    await stepped(building, `the image phase of ${imagePath(recipe.machinefile)}`, async () => {
        await handed.bake(context, guest, recipe.machinefile);
    });
    await stepped(building, 'locking the login its base gave the build guest', async () => {
        await handed.seal(context, guest, system);
    });
    await stepped(building, 'stopping the build guest', async () => {
        await opened.stop(uncancelled(context), guest, building.guest);
    });
    return system;
}

// invariant: a build can reserve a new name only, so the previous disk and its record survive even a crash.
async function complete(building: Active): Promise<void> {
    const { at, book, clock, context, handed, opened, recipe } = building;
    const guest = recipe.guest();
    const system = await baked(building);
    await stepped(building, 'writing the record of the image', async () => {
        await reserve(context, book, at, {
            fetched: '',
            machinefile: recipe.machinefile,
            name: recipe.name,
            recipe: recipe.digest,
            source: recipe.base,
        });
    });
    building.recorded = true;
    let made: System = system;
    await stepped(building, 'making the image from the build guest', async () => {
        const created = await opened.create(context, at, guest, 'image');
        if (!created.receipt) {
            throw review(at);
        }
        building.image = created.receipt;
        made = created.system;
    });
    await dropGuest(building, 'the build guest');
    if (made === linux) {
        await provedClosed(building);
    }
    await stepped(building, 'taking back the record of the build guest', async () => {
        await confirmed(building);
        await handed.unmark(context, guest);
        building.unmarked = true;
    });
    await stepped(building, 'completing the image record', async () => {
        const { identity } = await confirmed(building);
        await book.amend(context, at, (was) =>
            written({
                ...(was ?? { name: recipe.name, source: recipe.base }),
                guest: identity,
                fetched: stamped(clock()),
                ...(made === linux && { sealed: true }),
                system: made,
            }),
        );
    });
}

async function confirmed({ at, opened, context, image }: Active): Promise<Receipt> {
    if (!image) {
        throw review(at);
    }
    await verified(opened, context, at, { receipt: image, running: false });
    return image;
}

export async function build(given: Building): Promise<void> {
    const building: Active = { ...given, recorded: false, removed: false };
    try {
        await complete(building);
    } finally {
        await Promise.all([building.guest?.release(), building.image?.release()]);
    }
}
