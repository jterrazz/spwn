import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { anImage, review, verified } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor, Receipt } from '../../../../hypervisor/contract/hypervisor.ts';
import { leftIn } from '../../../../hypervisor/contract/left.ts';
import { workingOn } from '../../../../hypervisor/contract/work.ts';
import type { Doubted } from '../../../contract/documents.ts';
import type { Asked, Foretold, Removed } from '../../application/gateway/store.ts';
import { nextGuestOf } from '../../domain/image.ts';
import type { Held, Known, Recipe } from '../../domain/image.ts';
import { besideName } from '../../domain/way.ts';
import { build, whole } from './build.ts';
import type { Handed } from './build.ts';
import { foretold, standing } from './foretold.ts';
import type { Naming } from './found.ts';
import type { Remains } from './interrupted.ts';
import { benchFree, claimed, cleared, freed, judgedFirst, marked, standsAt } from './naming.ts';
import { endedFor } from './orphans.ts';
import { sourceFreed } from './pulls.ts';
import type { Using } from './pulls.ts';
import { judge } from './reclaim.ts';
import { dropped, heldOf, noneHeld, reserve, stamped, written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { everyLeft, madeFor } from './remains.ts';
import { adopted, replaces, settle, swap } from './replacing.ts';
import { attempt, joined, uncancelled } from './undo.ts';
import { doubtedOf, judged } from './verdict.ts';

// value: what a build needs beyond the hypervisor, handed by the one file that names the bricks: the record that says
// Spwn made a guest, written on this Mac before the build guest is made and taken back once it is gone, which makes
// the build guest a machine of the engine's making whose admin steps go through the port of root as any guest's do;
// the image phase of a Machinefile, carried out on that guest by the Machinefile's own apply; and the login the base
// gave the guest's user, locked as its system asks before the image is made from it. With none of them, nothing is
// built.
export type Builds = Partial<Handed>;

// value: the images the engine fetched on this Mac, held as guests of the hypervisor open answers, each known by its
// record in the engine's memory.
export class Images {
    readonly #open: (context: Context) => Promise<Hypervisor>;
    readonly #book: Book<ImageRecord>;
    readonly #clock: () => Date;
    readonly #builds: Builds;
    readonly #machines: Using['machines'];

    constructor(given: {
        readonly book: Book<ImageRecord>;
        readonly builds: Builds;
        readonly clock: () => Date;
        readonly machines?: Using['machines'];
        readonly open: (context: Context) => Promise<Hypervisor>;
    }) {
        this.#open = given.open;
        this.#book = given.book;
        this.#clock = given.clock;
        this.#builds = given.builds;
        this.#machines = given.machines;
    }

    async #guest(
        context: Context,
        name: string,
    ): Promise<readonly [Hypervisor, Guest | undefined]> {
        const opened = await this.#open(context);
        const guests = await opened.guests(context);
        return [opened, guests.find((one) => one.name === name)];
    }

    // invariant: a record is an image's only when it is kept under the name it says of itself.
    async #record(context: Context, name: string): Promise<ImageRecord | undefined> {
        const [kept, found] = await this.#book.get(context, name);
        return found && kept?.name === name ? kept : undefined;
    }

    async #naming(context: Context): Promise<Naming> {
        const { holds, markable, underway, unfinished, unmark } = this.#builds;
        return {
            book: this.#book,
            holds,
            opened: await this.#open(context),
            unmark,
            ...(markable && { markable }),
            ...(underway && { underway }),
            ...(unfinished && { unfinished }),
        };
    }

    async foretold(context: Context, asked: Asked): Promise<Foretold> {
        const told = await foretold(context, await this.#naming(context), asked);
        if (asked.recipe !== undefined && told.makes !== 'none') {
            whole(this.#builds, asked.recipe);
        }
        return told;
    }

    async standing(context: Context, name: string): Promise<Held | undefined> {
        return await standing(context, await this.#naming(context), name);
    }

    async replaces(context: Context, name: string, disk: number | undefined): Promise<boolean> {
        return await replaces(context, await this.#naming(context), name, disk);
    }

    async swap(context: Context, name: string): Promise<void> {
        const old = await this.#record(context, name);
        await swap(context, await this.#naming(context), name);
        await this.#freed(context, old);
    }

    async adopt(context: Context, name: string): Promise<void> {
        await adopted(context, await this.#naming(context), name);
    }

    async settle(context: Context, name: string): Promise<boolean> {
        return await settle(context, await this.#naming(context), name);
    }

    // invariant: only a sure reading writes the mark: a guest that is another one, or none where no identity was ever
    // kept to know a later one by. The guest Spwn made, back under its name, takes the mark away.
    async #judged(context: Context, opened: Hypervisor, kept: ImageRecord): Promise<Doubted> {
        const one = await judged(context, opened, kept.name, { record: kept, recorded: true });
        const lost = one.is === 'absent' && kept.guest === undefined;
        const foreign = lost || (one.is === 'strange' && one.other);
        const sure = foreign || one.is === 'ours';
        if (kept.fetched !== '' && sure && foreign !== (kept.foreign === true)) {
            await judge(context, this.#book, kept.name, { foreign, kept });
        }
        return doubtedOf(one);
    }

    // invariant: a copy made beside an image is named as one underway until its swap ended, so nothing says it left.
    async copying<T>(name: string, act: () => Promise<T>): Promise<T> {
        return await this.#working([nextGuestOf(name)], act);
    }

    async #working<T>(guests: readonly string[], act: () => Promise<T>): Promise<T> {
        const building = this.#builds.underway?.building;
        for (const guest of guests) {
            building?.add(guest);
        }
        try {
            return await act();
        } finally {
            for (const guest of guests) {
                building?.delete(guest);
            }
        }
    }

    async held(context: Context, name: string): Promise<readonly [Held, boolean]> {
        const kept = await this.#record(context, name);
        const [opened, guest] = await this.#guest(context, name);
        if (kept === undefined) {
            return [noneHeld, false];
        }
        const doubt = await this.#judged(context, opened, kept);
        if (guest === undefined || kept.fetched === '') {
            return [{ ...noneHeld, ...doubt }, false];
        }
        return [{ ...heldOf(kept), ...doubt }, true];
    }

    // invariant: an image built here is one whose record names the Machinefile it was built from, whether its guest is
    // there or not, under a key that is an image's name; a record whose build still runs, a damaged one, or one kept
    // under a key no image may have, is none.
    async built(context: Context): Promise<ReadonlyMap<string, Held>> {
        const [entries] = await this.#book.list(context);
        const found = new Map<string, Held>();
        for (const entry of entries) {
            const kept = entry.document;
            if (
                anImage(entry.key) &&
                kept.name === entry.key &&
                (kept.machinefile ?? '') !== '' &&
                kept.fetched !== ''
            ) {
                found.set(entry.key, heldOf(kept));
            }
        }
        return found;
    }

    async recorded(context: Context, name: string): Promise<readonly [Held, boolean]> {
        const kept = await this.#record(context, name);
        return kept === undefined ? [noneHeld, false] : [heldOf(kept), true];
    }

    // invariant: a build runs in a guest of its own, a machine of the engine's making by its record, written before the
    // guest is fetched; a guest of the image's or the build's name made by hand is never deleted for it, nor marked.
    // What an interrupted build left is cleared when its identity proves it, and is never taken on a doubt.
    async build(asked: Context, recipe: Recipe, beside = false): Promise<void> {
        const handed = whole(this.#builds, recipe);
        const guest = recipe.guest();
        const context = workingOn(asked, { act: 'build', guest });
        const at = beside ? nextGuestOf(recipe.name) : recipe.name;
        const naming = await this.#naming(context);
        await endedFor(context, this.#leaving(), recipe.name);
        await freed(context, naming, at);
        await benchFree(context, naming, recipe.name);
        await this.#working(beside ? [guest] : [guest, at], async () => {
            await marked(handed.mark(context, guest, recipe.base), recipe.name);
            await build({
                at,
                book: this.#book,
                clock: this.#clock,
                context,
                handed,
                opened: naming.opened,
                recipe,
            });
        });
    }

    async #freed(context: Context, gone: ImageRecord | undefined) {
        const at = { ...this.#leaving(), machines: this.#machines };
        return gone === undefined ? undefined : await sourceFreed(context, at, gone);
    }

    #leaving() {
        return { ...this.#builds, book: this.#book, open: this.#open };
    }

    async left(context: Context): Promise<readonly Remains[]> {
        return await everyLeft(context, this.#leaving());
    }

    async remains(context: Context, name: string): Promise<readonly string[]> {
        return await madeFor(context, await this.#naming(context), name);
    }

    // invariant: the provisional record is ours to undo. A failed fetch conveys no right to delete a guest by name: the
    // hypervisor alone cleans up a clone before it returns, and the record stays with a guest it says it left.
    // What an earlier engine left running for the image is ended first, so two never fetch it at once.
    async fetch(context: Context, image: Known, beside = false): Promise<void> {
        const at = beside ? nextGuestOf(image.name) : image.name;
        await this.#working(beside ? [] : [at], async () => {
            await this.#fetched(context, image, at);
        });
    }

    async #fetched(asked: Context, { name, source }: Known, at: string): Promise<void> {
        const context = workingOn(asked, { act: 'fetch', guest: at });
        const naming = await this.#naming(context);
        await endedFor(context, this.#leaving(), name);
        const { opened } = naming;
        await freed(context, naming, at);
        await reserve(context, this.#book, at, { fetched: '', name, source });
        let receipt: Receipt | undefined;
        try {
            ({ receipt } = await opened.fetch(context, at, source, 'image'));
            if (!receipt) {
                throw review(at);
            }
            await verified(opened, context, at, { receipt, running: false });
            const { identity } = receipt;
            await this.#book.amend(context, at, (was) =>
                written({
                    ...(was ?? { name, source }),
                    guest: identity,
                    fetched: stamped(this.#clock()),
                }),
            );
        } catch (error) {
            const undo = uncancelled(context);
            const left = receipt && (await attempt(opened.delete(undo, at, receipt)));
            const why = left === undefined ? error : review(at, error);
            const stands = left === undefined ? leftIn(error)?.identity : receipt?.identity;
            throw joined(why, left, await attempt(dropped(undo, this.#book, at, stands)));
        } finally {
            await receipt?.release();
        }
    }

    // invariant: a name nothing of Spwn's claims is no image, and is answered so where the hypervisor cannot be opened.
    async #standing(context: Context, name: string): Promise<Naming | undefined> {
        const claims = { book: this.#book, holds: this.#builds.holds };
        if (!besideName(name) && !(await claimed(context, claims, name))) {
            return undefined;
        }
        const at = await this.#naming(context);
        return (await standsAt(context, at, name)) ? at : undefined;
    }

    async judged(context: Context, name: string): Promise<string | undefined> {
        const at = await this.#standing(context, name);
        return at === undefined ? undefined : await judgedFirst(context, at, name);
    }

    async delete(context: Context, name: string): Promise<Removed | undefined> {
        const at = await this.#standing(context, name);
        if (at === undefined) {
            return undefined;
        }
        const ended = await endedFor(context, this.#leaving(), name);
        const kept = await this.#record(context, name).catch(() => undefined);
        const gone = (await cleared(context, at, name)) || ended;
        const download = await this.#freed(context, kept);
        return gone ? { ...(download && { download }) } : undefined;
    }
}
