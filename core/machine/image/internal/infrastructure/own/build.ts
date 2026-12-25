import { progressOf } from '../../../../../kernel/call/progress.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { review, verified } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Hypervisor, Receipt, System } from '../../../../hypervisor/contract/hypervisor.ts';
import { leftIn } from '../../../../hypervisor/contract/left.ts';
import { unpinned as guestUnpinned } from '../../../../hypervisor/contract/modes.ts';
import { imagePath } from '../../../../machinefile/contract/machinefile.ts';
import { buildFailed, unpinned } from '../../../contract/modes.ts';
import type { Recipe } from '../../domain/image.ts';
import { deleteOf } from '../../domain/way.ts';
import type { Underway } from './interrupted.ts';
import { dropped, reserve, stamped, written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { attempt, is, joined, uncancelled } from './undo.ts';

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

// value: the original guest and image stay open until the build has finished or rollback is complete.
type Active = Building & {
    guest?: Receipt;
    image?: Receipt;
    recorded: boolean;
    removed: boolean;
    unmarked?: boolean;
};

function handedAll(builds: Partial<Handed>): Handed | undefined {
    const { awake, bake, mark, seal, unmark } = builds;
    return awake && bake && mark && seal && unmark
        ? { ...builds, awake, bake, mark, seal, unmark }
        : undefined;
}

export function whole(builds: Partial<Handed>, { name }: Recipe): Handed {
    const handed = handedAll(builds);
    if (handed === undefined) {
        throw buildFailed.of(`${name}: this engine is handed no way to build an image`);
    }
    return handed;
}

async function unmade(
    building: Active,
    undo: Context,
    { cause, why }: { readonly cause: unknown; readonly why: unknown },
): Promise<unknown> {
    const { at, book, image, opened, recipe } = building;
    let said = why;
    let stands = image ? undefined : leftIn(cause)?.identity;
    if (image) {
        const left = await attempt(opened.delete(undo, at, image));
        if (left !== undefined) {
            stands = image.identity;
            said = buildFailed.because(
                `${recipe.name}: check the image guest manually`,
                joined(why, left),
            );
        }
    }
    return joined(said, await attempt(dropped(undo, book, at, stands)));
}

// invariant: a build guest its clone left keeps its record, with the identity it was given if it was given one.
async function benchDropped(building: Active, undo: Context, cause: unknown): Promise<void> {
    const { guest, handed, opened, recipe } = building;
    const name = recipe.guest();
    const left = guest ? undefined : leftIn(cause);
    if (left !== undefined) {
        if (left.identity !== '') {
            await handed.prove?.(undo, name, left.identity);
        }
        throw left;
    }
    if (!guest || building.removed) {
        return;
    }
    const standing = await verified(opened, undo, name, { receipt: guest });
    if (standing.running) {
        await opened.stop(undo, name, guest);
    }
    await opened.delete(undo, name, guest);
}

// invariant: no guest is removed here on its record alone. A build guest that could not be removed keeps its record,
// which lets the next build, or a delete, take it away. A guest already removed is never sought again during rollback.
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
        why = await unmade(building, undo, { cause, why });
    }
    const gone = await attempt(benchDropped(building, undo, cause));
    if (gone !== undefined) {
        handed.underway?.stuck.add(guest);
        const left = leftIn(gone);
        const way =
            left?.identity === ''
                ? `Nothing proves it is Spwn's, so it stays until you run \`${deleteOf(guest)}\` at a terminal and type its name`
                : "Its record was kept, so the next build removes it once it is proved to be Spwn's";
        return buildFailed.because(
            `${recipe.name}: ${guest} may still be there. ${way}`,
            leftIn(cause) === gone ? why : joined(why, gone),
        );
    }
    return building.unmarked === true
        ? why
        : joined(why, await attempt(handed.unmark(undo, guest)));
}

// value: one step of a build, which undoes the build and throws when it fails, or when the build ended before it.
async function stepped(building: Active, step: string, act: () => Promise<void>): Promise<void> {
    const { signal } = building.context;
    const cause = signal.aborted
        ? new Error('the build was cancelled before this step')
        : await attempt(act());
    if (cause !== undefined) {
        throw await undone(building, { cause, step });
    }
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
    await stepped(building, 'waiting for the build guest to answer', async () => {
        await handed.awake(context, guest);
    });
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
    await stepped(building, 'deleting the build guest', async () => {
        await opened.delete(uncancelled(context), guest, building.guest);
        building.removed = true;
    });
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
