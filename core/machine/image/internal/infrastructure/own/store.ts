import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import { anImage, identityOf } from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../../hypervisor/contract/modes.ts';
import { buildFailed, running } from '../../../contract/modes.ts';
import type { Held, Known, Recipe } from '../../domain/image.ts';
import { build } from './build.ts';
import type { Handed } from './build.ts';
import { withdraw } from './reclaim.ts';
import { heldOf, noneHeld, stamped, written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { attempt, is, joined, refused, uncancelled } from './undo.ts';

// value: what a build needs beyond the hypervisor, handed by the one file that names the bricks: the record that says
// Spwn made a guest, written on this Mac before the build guest is made and taken back once it is gone, which makes
// the build guest a machine of the engine's making whose admin steps go through the port of root as any guest's do;
// the image phase of a Machinefile, carried out on that guest by the Machinefile's own apply; and the login the base
// gave the guest's user, locked as its system asks before the image is made from it. With none of them, nothing is
// built.
export type Builds = Partial<Handed>;

function complete(builds: Builds): Handed | undefined {
    const { bake, mark, seal, unmark } = builds;
    return bake === undefined || mark === undefined || seal === undefined || unmark === undefined
        ? undefined
        : { bake, mark, seal, unmark };
}

// value: a guest held under an image's name, deleted before its fetch: only one of the engine's fetching and stopped.
async function replaced(
    context: Context,
    opened: Hypervisor,
    book: Book<ImageRecord>,
    standing: { readonly found: boolean; readonly guest: Guest },
): Promise<void> {
    const { found, guest } = standing;
    if (!found) {
        throw taken.of(guest.name);
    }
    if (guest.running) {
        throw running.of(guest.name);
    }
    await withdraw(context, book, guest.name);
    const thrown = await attempt(opened.delete(context, guest.name));
    if (thrown !== undefined) {
        throw refused(guest.name, thrown);
    }
}

// value: the images the engine fetched on this Mac, held as guests of the hypervisor open answers, each known by its
// record in the engine's memory.
export class Images {
    readonly #open: (context: Context) => Promise<Hypervisor>;
    readonly #book: Book<ImageRecord>;
    readonly #clock: () => Date;
    readonly #builds: Builds;

    constructor(given: {
        readonly book: Book<ImageRecord>;
        readonly builds: Builds;
        readonly clock: () => Date;
        readonly open: (context: Context) => Promise<Hypervisor>;
    }) {
        this.#open = given.open;
        this.#book = given.book;
        this.#clock = given.clock;
        this.#builds = given.builds;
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

    async held(context: Context, name: string): Promise<readonly [Held, boolean]> {
        const kept = await this.#record(context, name);
        const [opened, guest] = await this.#guest(context, name);
        if (
            kept?.guest !== undefined &&
            (!guest || (await identityOf(opened, context, name)) !== kept.guest)
        ) {
            await withdraw(context, this.#book, name, kept.guest);
        }
        if (kept === undefined || guest === undefined || kept.fetched === '') {
            return [noneHeld, false];
        }
        return [heldOf(kept), true];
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
    // guest is fetched; a guest of the image's or the build's name made by hand is never deleted for it, nor marked,
    // and an image held before is replaced only once it is stopped.
    async build(context: Context, recipe: Recipe): Promise<void> {
        const handed = complete(this.#builds);
        if (handed === undefined) {
            throw buildFailed.of(`${recipe.name}: this engine is handed no way to build an image`);
        }
        const guest = recipe.guest();
        const [opened, image] = await this.#guest(context, recipe.name);
        const kept = await this.#record(context, recipe.name);
        if (image !== undefined && kept === undefined) {
            throw taken.of(recipe.name);
        }
        if (image?.running === true) {
            throw running.of(recipe.name);
        }
        const [, there] = await this.#guest(context, guest);
        if (there !== undefined) {
            throw taken.of(guest);
        }
        await handed.mark(context, guest, recipe.base);
        await build({
            book: this.#book,
            clock: this.#clock,
            context,
            found: async (asked, name) => {
                const [, left] = await this.#guest(asked, name);
                return left;
            },
            handed,
            heldBefore: image !== undefined,
            opened,
            recipe,
        });
    }

    // invariant: the record is written before the guest is fetched, its time empty until the fetch ends, so no guest of
    // the engine's fetching is ever left without one; a fetch that fails takes its guest back, then its record. An image
    // held at another source is deleted first, only once its guest is stopped. A guest of that name made by hand, with
    // no record, is never deleted for it: the fetch is refused as the name taken.
    async fetch(context: Context, image: Known): Promise<void> {
        const [opened, guest] = await this.#guest(context, image.name);
        const found = (await this.#record(context, image.name)) !== undefined;
        if (guest !== undefined) {
            await replaced(context, opened, this.#book, { found, guest });
        }
        await this.#book.amend(context, image.name, () =>
            written({ fetched: '', name: image.name, source: image.source }),
        );
        const thrown = await attempt(opened.fetch(context, image.name, image.source));
        if (thrown !== undefined) {
            throw await this.#unfetched(context, opened, { name: image.name, thrown });
        }
        const identity = await identityOf(opened, context, image.name, true);
        await this.#book.amend(context, image.name, (was) =>
            written({
                ...(was ?? { name: image.name, source: image.source }),
                guest: identity,
                fetched: stamped(this.#clock()),
            }),
        );
    }

    async #unfetched(
        context: Context,
        opened: Hypervisor,
        failed: { readonly name: string; readonly thrown: unknown },
    ): Promise<unknown> {
        const { name, thrown } = failed;
        const undo = uncancelled(context);
        let why = thrown;
        if (!is(thrown, taken)) {
            const [, left] = await this.#guest(undo, name);
            if (left !== undefined) {
                why = joined(thrown, await attempt(opened.delete(undo, name)));
            }
        }
        return joined(why, await attempt(this.#book.delete(undo, name)));
    }

    // invariant: an image deleted loses its record only once its guest is gone; a guest that runs is refused, never
    // stopped for it.
    async delete(context: Context, name: string): Promise<void> {
        const [opened, guest] = await this.#guest(context, name);
        if (guest !== undefined) {
            await withdraw(context, this.#book, name);
            const thrown = await attempt(opened.delete(context, name));
            if (thrown !== undefined) {
                throw refused(name, thrown);
            }
        }
        await this.#book.delete(context, name);
    }
}
