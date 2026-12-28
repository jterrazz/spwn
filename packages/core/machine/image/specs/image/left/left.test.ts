import { ask, Router } from '../../../../../kernel/call/call.ts';
import { given, named } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { personAsked, shownAs } from '../../../../../kernel/confirmation/known.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { stalled } from '../../../../hypervisor/contract/modes.ts';
import { Built, clock, older, pinned, plant } from '../../../__tests__/image/images.ts';
import { own, reclaimable } from '../../../composition.ts';
import { list, remove, update } from '../../../contract/images.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';

const context = background();

type Made = Awaited<ReturnType<NonNullable<Parameters<typeof own>[0]['inventory']>>>;

// value: the images of the engine over a fake hypervisor whose registry holds both macOS images, with the machines
// made from them and the builds underway given, and what the engine asks of what was fetched.
function engine(made: () => Promise<Made> = async () => await Promise.resolve([])) {
    const technology = new Technology().registry(pinned, 'macos').registry(older, 'macos');
    const shelf: Process = inProcess();
    const built = new Built(() => false);
    const at = {
        builds: built.builds(),
        clock,
        inventory: async () => await made(),
        open: async () => await Promise.resolve(fake(technology)),
        recipes: undefined,
        shelf,
    };
    const calls = own(at);
    const run = async (name: string, on: Context, image: string): Promise<unknown> => {
        const call = calls.find((one) => one.meta().name === name);
        return await call?.invoke(on, JSON.stringify({ image }));
    };
    return {
        asks: async (image: string) =>
            await run(remove.name, personAsked(context), image)
                .then(() => '')
                .catch((error: unknown) => String(from(error))),
        built,
        deletes: async (image: string) => {
            const seen = await run(remove.name, personAsked(context), image)
                .then(() => '')
                .catch((error: unknown) => from(error).seen);
            const shown = shownAs(context, seen);
            return await run(remove.name, given(named(shown, image)), image);
        },
        fetches: async (image: string) => {
            await run(update.name, given(context), image);
        },
        images: reclaimable(at),
        listed: async (image: string): Promise<unknown> => {
            const router = new Router();
            router.list(...calls);
            const answer = await ask(context, router, list, {});
            return answer.images.find((one) => one.name === image)?.download;
        },
        shelf,
        technology,
    };
}

// value: a list of the images fetched that hangs once it answered as many times as given; it answers how many were asked.
function hanging(technology: Technology, answered: number): () => number {
    const read = technology.pulls.list.bind(technology.pulls);
    let lists = 0;
    Object.assign(technology.pulls, {
        list: async (on: Context) => {
            lists += 1;
            return await (lists <= answered ? read(on) : Promise.reject(stalled.of('list')));
        },
    });
    return () => lists;
}

// value: what is said of an image Spwn did not fetch.
const byHand = `Spwn did not fetch it, or cannot prove it did; to take it away, delete the folder ~/kept/${pinned}`;

describe('left', () => {
    test('an image deleted takes the image it was fetched from with it, and nothing is left', async () => {
        // Given - macos, fetched
        const { deletes, fetches, images, technology } = engine();
        await fetches('macos');
        const fetched = technology.pulls.sources();
        const all = await images.pulls.all(context);

        // When - it is deleted
        const answer = await deletes('macos');

        // Then - what was fetched went after its guest, and the answer says how much
        expect([
            fetched,
            technology.pulls.sources(),
            await images.pulls.list(context),
        ]).toStrictEqual([[pinned], [], []]);
        expect(technology.asked().at(-1)).toBe(`free ${pinned}`);
        expect(answer).toStrictEqual({ download: { size: 5000 }, name: 'macos' });
        expect([all, await images.pulls.all(context)]).toStrictEqual([
            [{ source: pinned, taken: 5000 }],
            [],
        ]);
    });

    test('an image that was there before Spwn stays, and is said left, with nobody it can be told to be of', async () => {
        // Given - an image pulled by hand, then macos fetched from it
        const { deletes, fetches, images, technology } = engine();
        technology.pulls.before(pinned);
        await fetches('macos');

        // When - macos is deleted, and what is left is freed
        await deletes('macos');
        const freed = await images.pulls.free(context, [pinned]);

        // Then - it is named and left
        expect([freed, await images.pulls.list(context)]).toStrictEqual([
            [],
            [{ ours: false, source: pinned, stays: byHand, taken: 5000 }],
        ]);
    });

    test('an image Spwn did not fetch is never said freed by the machine that shares it, but by hand', async () => {
        // Given - an image pulled by hand, macos fetched from it, and a machine made of macos
        const { asks, deletes, fetches, images, technology } = engine(
            async () =>
                await Promise.resolve([
                    { id: 'dev', image: 'macos', name: 'Dev', system: 'macos' as const },
                ]),
        );
        technology.pulls.before(pinned);
        await fetches('macos');
        await technology.create(context, 'dev', 'macos');

        // When - macos is deleted, then the images left are read
        const asked = await asks('macos');
        const answer = await deletes('macos');
        const [left] = await images.pulls.list(context);

        // Then - each says that Spwn did not fetch it and the folder to delete, and nothing of that machine
        expect(asked).toContain(`stays, 4.9 GB: ${byHand}`);
        expect(answer).toStrictEqual({ download: { size: 5000, stays: byHand }, name: 'macos' });
        expect(left).toStrictEqual({
            machines: ['Dev'],
            ours: false,
            source: pinned,
            stays: byHand,
            taken: 5000,
        });
    });

    test.each([
        ['another image names it', 'image'],
        ['a build started from it', 'build'],
        ['a record that cannot be read may name it', 'damaged'],
    ] as const)('what was fetched stays while %s', async (_said, by) => {
        // Given - macos, fetched, and something else that uses, or may use, what it came from
        const { built, deletes, fetches, shelf, technology } = engine();
        await fetches('macos');
        if (by === 'image') {
            plant(shelf, { fetched: '2026-10-01T09:00:00Z', name: 'mine', source: pinned });
        } else if (by === 'build') {
            built.made.set('build-dev', pinned);
        } else {
            shelf.plant(store.name, 'broken', new TextEncoder().encode('{'));
        }

        // When - macos is deleted
        await deletes('macos');

        // Then - its guest went, and what it came from is still there
        expect([await technology.guests(), technology.pulls.sources()]).toStrictEqual([
            [],
            [pinned],
        ]);
    });

    test('what a machine was made from stays with its name, and goes once the machine is gone', async () => {
        // Given - a machine made from macos, and one from an image of Linux
        let made: Made = [
            { id: 'dev', image: 'macos', name: 'Dev', system: 'macos' },
            { id: 'box', image: '@spwn/ubuntu-24.04', name: 'Box', system: 'linux' },
        ];
        const { asks, deletes, fetches, images, technology } = engine(
            async () => await Promise.resolve(made),
        );
        await fetches('macos');
        await technology.create(context, 'dev', 'macos');
        await technology.create(context, 'box', 'macos');
        await technology.delete(context, 'box');

        // When - macos is deleted, and what is left is freed, before and after the first machine goes
        const asked = await asks('macos');
        const answer = await deletes('macos');
        const left = await images.pulls.list(context);
        const held = await images.pulls.free(context, [pinned]);
        made = made.slice(1);
        await technology.delete(context, 'dev');
        const after = await images.pulls.list(context);
        const freed = await images.pulls.free(context, [pinned]);

        // Then - the question and the answer name that machine and what frees it, and the other never holds it
        const why =
            'Dev may share its disk; once Dev is deleted, `spwn-next storage free --folder images` frees it';
        expect(asked).toContain(`the copy downloaded for it stays, 4.9 GB: ${why}`);
        expect(answer).toStrictEqual({ download: { size: 5000, stays: why }, name: 'macos' });
        expect([left, held, after, freed, technology.pulls.sources()]).toStrictEqual([
            [{ machines: ['Dev'], ours: true, source: pinned, stays: why, taken: 5000 }],
            [],
            [{ ours: true, source: pinned, taken: 5000 }],
            [pinned],
            [],
        ]);
    });

    test('a guest made from another image, or there before, holds nothing, whatever records say', async () => {
        // Given - a machine of an older image whose record says macos, and a guest of no record, then macos fetched
        const { deletes, fetches, technology } = engine(
            async () => await Promise.resolve([{ image: 'macos', name: 'dev', system: 'macos' }]),
        );
        await technology.fetch(context, 'dev', older);
        await technology.fetch(context, 'theirs', older);
        await fetches('macos');

        // When - macos is deleted
        const answer = await deletes('macos');

        // Then - what it came from went, and what those two came from is still there
        expect(answer).toStrictEqual({ download: { size: 5000 }, name: 'macos' });
        expect(technology.pulls.sources()).toStrictEqual([older]);
    });

    test('an image whose own disk tells nothing stays while a guest is there', async () => {
        // Given - macos, fetched, beside a guest, and no disk of an image that can be read
        const { deletes, fetches, technology } = engine();
        await fetches('macos');
        await technology.fetch(context, 'theirs', older);
        technology.pulls.blind = true;

        // When - macos is deleted
        const answer = await deletes('macos');

        // Then - it stays, for a machine nobody can name
        expect(technology.pulls.sources()).toContain(pinned);
        expect(JSON.stringify(answer)).toContain('Spwn could not read which');
    });

    test('a guest no record names holds what it was made from, or what it may be, by its name', async () => {
        // Given - macos, fetched, a guest made from it by something else, and one whose disk cannot be read
        const { deletes, fetches, images, technology } = engine();
        await fetches('macos');
        await technology.fetch(context, 'theirs', pinned);
        await technology.fetch(context, 'unread', older);
        technology.pulls.unread.add('unread');

        // When - macos is deleted, and what is left is freed
        await deletes('macos');
        const freed = await images.pulls.free(context, [pinned]);

        // Then - it stays, with the names of both
        const shared =
            'theirs, unread may share its disk; once they are deleted, `spwn-next storage free --folder images` frees it';
        const left = await images.pulls.list(context);
        expect([freed, left.find((one) => one.source === pinned)]).toStrictEqual([
            [],
            {
                machines: ['theirs', 'unread'],
                ours: true,
                source: pinned,
                stays: shared,
                taken: 5000,
            },
        ]);
    });

    test('machines that cannot be read cost their names alone, and the image is deleted all the same', async () => {
        // Given - an inventory of the machines that is refused
        const { deletes, fetches, images, technology } = engine(
            async () => await Promise.reject(new Error('unread')),
        );
        await fetches('macos');
        await technology.create(context, 'spwn-dev', 'macos');

        // When - macos is deleted, and what is left is freed
        await deletes('macos');
        const freed = await images.pulls.free(context, [pinned]);

        // Then - its guest went, and what it came from is left for the guest that shares it
        const heldBy =
            'spwn-dev may share its disk; once spwn-dev is deleted, `spwn-next storage free --folder images` frees it';
        const guests = await technology.guests();
        expect([
            guests.map((one) => one.name),
            freed,
            await images.pulls.list(context),
        ]).toStrictEqual([
            ['spwn-dev'],
            [],
            [{ machines: ['spwn-dev'], ours: true, source: pinned, stays: heldBy, taken: 5000 }],
        ]);
    });

    test('a list of the images that answers late keeps what was fetched, and its free is refused', async () => {
        // Given - an image left, and a hypervisor whose list hangs once the image is about to go
        const { images, technology } = engine();
        technology.pulls.fetched(pinned);
        const lists = hanging(technology, 1);

        // When - it is freed
        const freed = await images.pulls.free(context, [pinned]).then(String).catch(from);

        // Then - the free says why, and the image stays
        expect(freed).toMatchObject({ mode: stalled });
        expect([lists(), technology.pulls.sources()]).toStrictEqual([2, [pinned]]);
    });

    test('a free cut short by a list that hangs says what went before it', async () => {
        // Given - two images left, and a hypervisor whose list hangs once the first one went
        const { images, technology } = engine();
        technology.pulls.fetched(pinned);
        technology.pulls.fetched(older);
        hanging(technology, 2);

        // When - both are freed
        const freed = await images.pulls.free(context, [pinned, older]).catch(from);

        // Then - the one that went is told with the reason, and the other one stays
        const [kept = ''] = technology.pulls.sources();
        const went = kept === pinned ? older : pinned;
        expect(technology.pulls.sources()).toHaveLength(1);
        expect(freed).toMatchObject({ mode: stalled, subject: `list; gone: ${went}` });
    });

    test('a machine made as an image is about to go keeps it', async () => {
        // Given - an image left, and a machine made from it between the list and the deletion
        let reads = 0;
        const { images, technology } = engine(async () => {
            reads += 1;
            await (reads === 1 ? technology.fetch(context, 'dev', pinned) : undefined);
            return [];
        });
        technology.pulls.fetched(pinned);

        // When - it is freed
        const freed = await images.pulls.free(context, [pinned]);

        // Then - it stays
        expect([freed, technology.pulls.sources()]).toStrictEqual([[], [pinned]]);
    });

    test('the question of a deletion says that the download goes too, with its size, or why it stays', async () => {
        // Given - macos, fetched by Spwn, and the same where the image was there before
        const { asks, fetches, listed } = engine();
        await fetches('macos');
        const before = engine();
        before.technology.pulls.before(pinned);
        await before.fetches('macos');

        // When - each deletion asks its word
        const said = await asks('macos');
        const kept = await before.asks('macos');
        const rows = [await listed('macos'), await before.listed('macos')];

        // Then - each says which, as its row does
        const stays = byHand;
        expect(rows).toStrictEqual([{ size: 5000 }, { size: 5000, stays }]);
        expect(said).toContain('the copy downloaded for it goes too, 4.9 GB');
        expect(kept).toContain(`the copy downloaded for it stays, 4.9 GB: ${stays}`);
    });

    test('an image fetched again from a newer one takes the older one with it', async () => {
        // Given - macos, fetched from an older image than the one this build pins
        const { fetches, shelf, technology } = engine();
        await technology.fetch(context, 'macos', older);
        const guest = await technology.identity(context, 'macos');
        plant(shelf, { fetched: '2026-10-01T09:00:00Z', guest, name: 'macos', source: older });

        // When - it is updated
        await fetches('macos');

        // Then - the newer one alone is kept
        expect(technology.pulls.sources()).toStrictEqual([pinned]);
    });

    test('an image reclaimed at night takes what it was fetched from with it', async () => {
        // Given - macos, fetched, that no machine needs
        const { fetches, images, technology } = engine();
        await fetches('macos');
        const [candidate] = await images.candidates(context);

        // When - it is reclaimed
        await images.free(context, candidate ?? { guest: '', name: '' });

        // Then - nothing it was fetched from is left
        expect(technology.pulls.sources()).toStrictEqual([]);
    });
});
