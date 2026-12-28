import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { said } from '../../../__tests__/image/build/cancelling.ts';
import { asked, followed, guests, imageOf } from '../../../__tests__/image/build/cloned.ts';
import { bookOn, code, older, pinned } from '../../../__tests__/image/images.ts';
import { answering, engine, held, listed } from '../../../__tests__/image/replaced.ts';

// value: when a person gives his own guest the name of one a make clones: before its record is written, between that
// record and the clone, while no engine runs, or once the next one opened.
const instants = ['before', 'between', 'off', 'after'] as const;
type Instant = (typeof instants)[number];

// value: a technology that never places the guest of that name: its engine dies in that clone, or finds the name taken
// by a person's guest made just before it.
class Unplaced extends Technology {
    readonly reached = Promise.withResolvers<undefined>();
    readonly #cut: string;
    readonly #taken: boolean;

    constructor(cut: string, taken: boolean) {
        super({ disk: 12, identity: 'other', name: 'neighbor' });
        this.#cut = cut;
        this.#taken = taken;
        this.registry(older, 'macos').registry(pinned, 'macos');
    }

    override async fetch(context: Context, name: string, source: string, purpose?: 'image') {
        await this.#asks(name);
        return await super.fetch(context, name, source, purpose);
    }

    override async create(context: Context, name: string, from: string, purpose?: 'image') {
        await this.#asks(name);
        return await super.create(context, name, from, purpose);
    }

    // value: the guest a person makes himself, with Tart.
    async made(name: string): Promise<string> {
        await super.create(asked, name, 'neighbor');
        return await this.identity(asked, name);
    }

    async #asks(name: string): Promise<void> {
        if (name !== this.#cut) {
            return;
        }
        if (this.#taken) {
            await this.made(name);
        }
        this.reached.resolve(undefined);
        if (!this.#taken) {
            await Promise.withResolvers<never>().promise;
        }
    }
}

// value: the engine that opened after one that was asked for the image of that guest, a person's own guest made under
// its name at that instant, and what that guest is known by.
async function stranger(cut: string, instant: Instant) {
    const technology = new Unplaced(cut, instant === 'between');
    const name = imageOf(cut);
    const before = cut.startsWith('next-') ? await held(name, 500, technology) : undefined;
    const shelf = before?.shelf ?? inProcess();
    const first = before ?? engine(technology, shelf);
    if (instant === 'before') {
        await technology.made(cut);
    }
    const ended = said(first.ask(name));
    await (instant === 'before' || instant === 'between' ? ended : technology.reached.promise);
    if (instant === 'off') {
        await technology.made(cut);
    }
    const next = followed(first, technology, shelf);
    await next.opens();
    if (instant === 'after') {
        await technology.made(cut);
    }
    const identity = await technology.identity(asked, cut);
    return { ...next, identity, name, shelf, technology };
}

const cases = guests.flatMap((cut) => instants.map((instant) => ({ cut, instant })));

// invariant: a record is no right to delete: it is written before its guest is made, and says nothing of who made the
// one found there.
describe('stranger', () => {
    test.each(cases)('a guest a person made as $cut, $instant, stays', async (given) => {
        // Given - his guest under the name of one a make was to clone, and an engine that opened since
        const { cut, instant } = given;
        const { ask, identity, images, name, night, technology } = await stranger(cut, instant);

        // When - the image is asked for, its guest and itself deleted, and the night comes, with nothing typed
        const again = await code(ask(name));
        const alone = await code(images.delete(asked, { image: cut }));
        await code(images.delete(asked, { image: name }));
        await night();

        // Then - the make and the delete are refused, and the guest is the same
        const there = await listed(technology);
        expect([again === '', alone === '', there.includes(cut)]).toStrictEqual([
            false,
            false,
            true,
        ]);
        const now = await technology.identity(asked, cut);
        expect(now).toBe(identity);
    });

    test.each(guests)('an engine that opens drops the record of %s, never made', async (cut) => {
        // Given - an engine killed between the record and the clone, and the next one open, with a guest made since
        const { built, shelf } = await stranger(cut, 'after');

        // When - its record is looked for
        const [, kept] = await bookOn(shelf).get(asked, cut);

        // Then - none is left to speak for that guest
        expect([kept, built.made.has(cut)]).toStrictEqual([false, false]);
    });

    test.each(guests)('a person who types the name of %s deletes it', async (cut) => {
        // Given - a guest made while the engine was off, which its record leaves in doubt
        const { images, technology } = await stranger(cut, 'off');

        // When - its delete is asked, and its name typed
        await answering(cut, async (context) => await images.delete(context, { image: cut }));

        // Then - it goes
        const there = await listed(technology);
        expect(there).not.toContain(cut);
    });
});
