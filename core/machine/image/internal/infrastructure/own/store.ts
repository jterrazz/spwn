import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../../kernel/record/record.ts';
import {
    anImage,
    identityOf,
    review,
    verified,
} from '../../../../hypervisor/contract/hypervisor.ts';
import type { Guest, Hypervisor, Receipt } from '../../../../hypervisor/contract/hypervisor.ts';
import { taken } from '../../../../hypervisor/contract/modes.ts';
import { buildFailed, running } from '../../../contract/modes.ts';
import type { Held, Known, Recipe } from '../../domain/image.ts';
import { build } from './build.ts';
import type { Handed } from './build.ts';
import { withdraw } from './reclaim.ts';
import { heldOf, noneHeld, occupied, reserve, stamped, written } from './record.ts';
import type { ImageRecord } from './record.ts';
import { attempt, joined, refused, uncancelled } from './undo.ts';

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

    // invariant: neither a name nor a saved identity permits a recoverable swap across a restart.
    async #available(context: Context, name: string): Promise<Hypervisor> {
        const opened = await this.#open(context);
        const guests = await opened.guests(context);
        const named = guests.filter(
            (one) => one.name.trim().toLowerCase().normalize('NFC') === name,
        );
        const [, found] = await this.#book.get(context, name);
        if (named.some((guest) => guest.running)) {
            throw running.of(name);
        }
        if (found || named.length > 0) {
            throw occupied(name);
        }
        return opened;
    }

    async held(
        context: Context,
        name: string,
        purpose?: 'update',
    ): Promise<readonly [Held, boolean]> {
        const kept = await this.#record(context, name);
        const [opened, guest] = await this.#guest(context, name);
        if (
            kept?.guest !== undefined &&
            (!guest || (await identityOf(opened, context, name)) !== kept.guest)
        ) {
            if (purpose === 'update') {
                throw occupied(name);
            }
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
    // and no existing image is replaced.
    async build(context: Context, recipe: Recipe): Promise<void> {
        const handed = complete(this.#builds);
        if (handed === undefined) {
            throw buildFailed.of(`${recipe.name}: this engine is handed no way to build an image`);
        }
        const guest = recipe.guest();
        const opened = await this.#available(context, recipe.name);
        const [, there] = await this.#guest(context, guest);
        if (there !== undefined) {
            throw taken.of(guest);
        }
        await handed.mark(context, guest, recipe.base);
        await build({
            book: this.#book,
            clock: this.#clock,
            context,
            handed,
            opened,
            recipe,
        });
    }

    // invariant: the provisional record is ours to undo. A failed fetch conveys no right to delete
    // a guest by name. Only the hypervisor can clean up a clone before it returns.
    async fetch(context: Context, image: Known): Promise<void> {
        const opened = await this.#available(context, image.name);
        await reserve(context, this.#book, { fetched: '', name: image.name, source: image.source });
        let receipt: Receipt | undefined;
        try {
            ({ receipt } = await opened.fetch(context, image.name, image.source, 'image'));
            if (!receipt) {
                throw review(image.name);
            }
            await verified(opened, context, image.name, { receipt, running: false });
            const { identity } = receipt;
            await this.#book.amend(context, image.name, (was) =>
                written({
                    ...(was ?? { name: image.name, source: image.source }),
                    guest: identity,
                    fetched: stamped(this.#clock()),
                }),
            );
        } catch (error) {
            const undo = uncancelled(context);
            const left = receipt && (await attempt(opened.delete(undo, image.name, receipt)));
            const why = left === undefined ? error : review(image.name, error);
            throw joined(why, left, await attempt(this.#book.delete(undo, image.name)));
        } finally {
            await receipt?.release();
        }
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
