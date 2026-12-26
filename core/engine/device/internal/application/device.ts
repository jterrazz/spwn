import { marshal } from '../../../../kernel/call/json.ts';
import type { Marked, Plan } from '../../../../kernel/call/meta.ts';
import { steppingOf } from '../../../../kernel/call/stepping.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Address, Reached } from '../../contract/address.ts';
import { bookOf } from '../../contract/device.ts';
import type {
    Entry,
    ForgetInput,
    Forgot,
    Keyed,
    Listing,
    PairInput,
    Row,
    ShowInput,
    Shown,
} from '../../contract/device.ts';
import {
    channelOff,
    noKey,
    noPresence,
    presenceRefused,
    unchecked,
    unknown,
    unpaired,
} from '../../contract/modes.ts';
import { maxGeneration, message, next } from '../domain/book.ts';
import type { Book } from '../domain/book.ts';
import { byPoints, encoded, publicOf, read } from '../domain/key.ts';
import type { Fingerprint } from '../domain/key.ts';
import {
    admitting,
    asking,
    forgetAsked,
    forgetPlan,
    forgetting,
    keyPlan,
    pairPlan,
    pairSeen,
} from './changing.ts';
import { accepted, declined } from './gateway/gateway.ts';
import { linkable, linkAsked, linkPlan, linkSeen } from './linking.ts';
import { unchanged } from './shown.ts';
import { bookKey, rowOf, rows, Trust } from './trust.ts';
import type { Given, Standing } from './trust.ts';

const encoder = new TextEncoder();

function generationAfter(standing: Standing): bigint {
    const book =
        standing.book.generation < maxGeneration ? standing.book.generation : maxGeneration;
    return next(standing.head.generation > book ? standing.head.generation : book);
}

export class Devices {
    readonly #given: Given;
    readonly #trust: Trust;
    // invariant: one change of the book at a time: a pairing and a forgetting read the head, write it, then write the
    // book, and none interleaves with another.
    #changing: Promise<void> = Promise.resolve();

    constructor(given: Given) {
        this.#given = given;
        this.#trust = new Trust(given);
    }

    async #alone<T>(step: () => Promise<T>): Promise<T> {
        const before = this.#changing;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#changing = promise;
        await before;
        try {
            return await step();
        } finally {
            resolve(undefined);
        }
    }

    async #linkable(context: Context, name: string): Promise<string> {
        return await linkable(this.#given, context, name, async () => await this.list(context));
    }

    async link(context: Context, name: string): Promise<Address> {
        return await this.#alone(async () => {
            const target = await this.#linkable(context, name);
            unchanged(context, name, linkSeen(this.#given.crypto, name, target));
            return await this.#given.routes.add(context, name, target);
        });
    }

    async linkPlan(context: Context, name: string): Promise<Plan> {
        return linkPlan(this.#given.crypto, name, await this.#linkable(context, name));
    }

    async linkSeen(context: Context, name: string): Promise<Marked> {
        return linkAsked(this.#given.crypto, name, await this.#linkable(context, name));
    }

    async reach(context: Context, name: string): Promise<Reached> {
        return await this.#given.routes.reach(context, name, await this.list(context));
    }
    async list(context: Context): Promise<Listing> {
        const { broken, own, standing, trusted } = await this.#trust.trusted(context);
        const linked = await this.#given.routes.list(context);
        return {
            ...(linked.length ? { linked } : {}),
            fingerprint: own,
            changed: standing.changed,
            unchecked: standing.unchecked,
            devices: rows(trusted),
            broken: rows(broken),
        };
    }

    async show(context: Context, input: ShowInput): Promise<Shown> {
        const { own, trusted } = await this.#trust.trusted(context);
        if (input.device === '') {
            return {
                ...(await this.#given.hardware?.(context).catch(() => ({}))),
                name: await this.#given.named(context),
                this: true,
                fingerprint: own,
                channels: this.#given.families().toSorted(byPoints),
                paired: '',
            };
        }
        const found = trusted.find((entry) => entry.name === input.device);
        if (found === undefined) {
            throw unknown.of(input.device);
        }
        const row = rowOf(found);
        return {
            name: row.name,
            this: false,
            fingerprint: row.fingerprint,
            channels: row.channels,
            paired: row.paired,
        };
    }

    async #seal(context: Context, entry: Entry): Promise<Entry> {
        let signature: Uint8Array;
        try {
            signature = await this.#given.key.sign(context, message(this.#given.crypto, entry));
        } catch (error) {
            throw noKey.because('this Mac', error);
        }
        return { ...entry, seal: encoded(signature) };
    }

    async #ask(context: Context, name: string, reason: string): Promise<void> {
        const { presence } = this.#given;
        const answer = await steppingOf(context)(async (own) => await presence.ask(own, reason));
        if (answer !== accepted) {
            throw answer === declined ? presenceRefused.of(name) : noPresence.of(name);
        }
    }

    // invariant: a device is let in only by the owner present at this Mac: its name, its key and its channels are read
    // first, then the head, then this Mac's key is made if it holds none; the owner is asked every time, and the entry is
    // sealed by this Mac's device key only once he accepts. The head is written before the book, so a write cut short
    // leaves one no head anchors, trusted nowhere. A book this Mac did not write starts again: none of it is sealed again.
    async pair(context: Context, input: PairInput): Promise<Row> {
        return await this.#alone(async () => {
            const pairing = await admitting(this.#given, this.#trust, context, input);
            const { admitted, entry, standing } = pairing;
            unchanged(context, input.name, pairSeen(this.#given.crypto, pairing));
            await this.#trust.own(context);
            await this.#ask(context, input.name, asking(pairing));
            const sealedEntry = await this.#seal(context, entry);
            const generation = generationAfter(standing);
            await this.#write(
                context,
                admitted.with(generation, [...admitted.devices.slice(0, -1), sealedEntry]),
            );
            return rowOf(sealedEntry);
        });
    }

    async pairPlan(context: Context, input: PairInput): Promise<Plan> {
        return await pairPlan(this.#given, this.#trust, context, input);
    }

    async forgetPlan(context: Context, input: ForgetInput): Promise<Plan> {
        return await forgetPlan(this.#given, this.#trust, context, input);
    }

    async forgetSeen(context: Context, input: ForgetInput): Promise<Marked> {
        return await forgetAsked(forgetting(this.#given, this.#trust, context, input.device));
    }

    // invariant: forgetting a paired device advances the head so an older copy cannot restore admission.
    // A route grants no admission. A shared name cannot identify which record to remove.
    async forget(context: Context, input: ForgetInput): Promise<Forgot> {
        return await this.#alone(async () => {
            const taking = await forgetting(this.#given, this.#trust, context, input.device);
            unchanged(context, input.device, taking);
            await (taking.taken === undefined
                ? this.#given.routes.book.delete(context, input.device)
                : this.#write(context, taking.taken.left));
            return { name: input.device };
        });
    }

    async #write(context: Context, book: Book): Promise<void> {
        try {
            await this.#given.anchor.write(context, book.head());
        } catch (error) {
            throw unchecked.because('the head', error);
        }
        const document = marshal({ kind: bookOf.kind, ...book.document() });
        await this.#given.book.put(context, bookKey, encoder.encode(document));
        this.#trust.raise(book.generation);
    }

    // invariant: a far call is answered only for a key this Mac trusts, asked again at every call, never once for a
    // link: the key's fingerprint is held by a sealed entry of an anchored book, and the entry was paired for the
    // channel the call is of. A book that cannot be read admits nobody. The device is known by the name this Mac gave
    // it, never by one it says of itself.
    async admit(context: Context, line: string, channel: string): Promise<Row> {
        const device = await this.recognize(context, line);
        if (!device.channels.includes(channel)) {
            throw channelOff.of(`${device.name}: ${channel}`);
        }
        return device;
    }

    // invariant: a key is recognized only when a trusted entry of a book the keychain anchors holds it, whatever
    // channels it was paired for, and never when it is this Mac's own.
    async recognize(context: Context, line: string): Promise<Row> {
        let presented: Fingerprint;
        try {
            presented = read(this.#given.crypto, line, '');
        } catch {
            throw unpaired.of('');
        }
        let standing: Standing;
        try {
            standing = await this.#trust.stand(context);
        } catch (error) {
            throw unpaired.because(presented, error);
        }
        if (standing.unchecked || standing.changed) {
            throw unpaired.of(presented);
        }
        const own = await this.#trust.ownOrNone(context);
        if (own === undefined) {
            throw unpaired.of(presented);
        }
        const entry = standing.book.holder(presented, publicOf(this.#given.crypto, own)?.point);
        if (entry === undefined) {
            throw unpaired.of(presented);
        }
        return rowOf(entry);
    }

    // value: the public line of this Mac's device key; `device.no-key` on a Mac that holds none.
    async own(context: Context): Promise<string> {
        return await this.#trust.own(context);
    }

    // invariant: the public line of this Mac's key and its fingerprint alone, made when there is none. It waits for no
    // other change, a pairing's word among them: the store of the key makes it once, whoever asks.
    async key(context: Context): Promise<Keyed> {
        const [line, made] = await this.#trust.made(context);
        const fingerprint = publicOf(this.#given.crypto, line)?.fingerprint ?? '';
        return { fingerprint, key: line, made };
    }

    async keyPlan(context: Context): Promise<Plan> {
        return await keyPlan(this.#trust, context);
    }

    // invariant: this Mac signs with its device key alone, and answers the public line it signed with beside the
    // signature; a Mac with no device key signs nothing.
    async sign(
        context: Context,
        signed: Uint8Array,
    ): Promise<readonly [line: string, signature: Uint8Array]> {
        const line = await this.#trust.kept(context);
        if (line === undefined) {
            throw noKey.of('this Mac');
        }
        try {
            return [line, await this.#given.key.sign(context, signed)];
        } catch (error) {
            throw noKey.because('this Mac', error);
        }
    }

    // value: a device this Mac trusts, by the name it gave it.
    async named(context: Context, name: string): Promise<Row> {
        const { trusted } = await this.#trust.trusted(context);
        const found = trusted.find((entry) => entry.name === name);
        if (found === undefined) {
            throw unknown.of(name);
        }
        return rowOf(found);
    }
}
