import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import {
    base,
    bookOn,
    builder,
    clock,
    code,
    devFile,
    from,
    images,
    older,
    pinned,
    plant,
    plantAt,
} from '../../../__tests__/image/images.ts';
import { answering } from '../../../__tests__/image/replaced.ts';

const context = background();
const fetched = '2026-10-01T09:00:00Z';

// value: an engine that dies at the act numbered `at`: before it takes effect, or just after it, and answers nothing
// from then on. `died` says so, and `revive` hands the same guests and memory to the next one.
function mortal(technology: Technology, shelf: ReturnType<typeof inProcess>, at: number) {
    const died = Promise.withResolvers<'died'>();
    let act = 0;
    const guarded =
        <Args extends readonly unknown[], T>(work: (...args: Args) => Promise<T>) =>
        async (...args: Args): Promise<T> => {
            const before = act;
            act += 2;
            if (before >= at) {
                died.resolve('died');
                return await Promise.withResolvers<never>().promise;
            }
            const ended = await work(...args);
            if (before + 1 === at) {
                died.resolve('died');
                return await Promise.withResolvers<never>().promise;
            }
            return ended;
        };
    const guests = {
        delete: technology.delete.bind(technology),
        fetch: technology.fetch.bind(technology),
        rename: technology.rename.bind(technology),
    };
    const rows = { amend: shelf.amend.bind(shelf), delete: shelf.delete.bind(shelf) };
    technology.delete = guarded(guests.delete);
    technology.fetch = guarded(guests.fetch);
    technology.rename = guarded(guests.rename);
    shelf.amend = guarded(rows.amend);
    shelf.delete = guarded(rows.delete);
    const revive = (): void => {
        Object.assign(technology, guests);
        Object.assign(shelf, rows);
    };
    return { died: died.promise, revive };
}

// value: macos held at another digest, whole and stopped.
async function held() {
    const technology = new Technology().registry(older, 'macos').registry(pinned, 'macos');
    const shelf = inProcess();
    await technology.fetch(context, 'macos', older);
    const guest = await technology.identity(context, 'macos');
    plant(shelf, { fetched, guest, name: 'macos', source: older });
    return { shelf, technology };
}

async function standing(technology: Technology): Promise<readonly string[]> {
    const guests = await technology.guests();
    return guests.map((one) => one.name);
}

describe('crashed', () => {
    test('an update cut at any act leaves a whole image, and the next one finishes it', async () => {
        // Given - every act of an update, before it and after it
        const ends: unknown[] = [];
        const fetches: number[] = [];
        let unproved = 0;
        for (let at = 0; ; at += 1) {
            const { shelf, technology } = await held();
            const { died, revive } = mortal(technology, shelf, at);
            const first = images(technology, shelf).update(context, { image: 'macos' });
            if ((await Promise.race([first, died])) !== 'died') {
                break;
            }
            const copies = await standing(technology);
            revive();

            // When - the next engine is asked for the same image
            const next = images(technology, shelf);
            let again = await code(next.update(context, { image: 'macos' }));
            if (again === 'image.build-left') {
                // Then - only a copy cut before its identity was kept needs its name typed
                unproved += 1;
                await answering(
                    'next-macos',
                    async (asked) => await next.delete(asked, { image: 'next-macos' }),
                );
                again = await code(next.update(context, { image: 'macos' }));
            }

            const [kept] = await bookOn(shelf).get(context, 'macos');
            const rows = await shelf.all(context);
            fetches.push(technology.asked().filter((one) => one.startsWith('fetch next')).length);
            ends.push([
                copies.length > 0,
                again,
                await standing(technology),
                rows.length,
                kept?.source,
                kept?.guest === (await technology.identity(context, 'macos')),
            ]);
        }

        // Then - the same end every time, and a copy that was whole is never fetched again
        expect(ends.length).toBeGreaterThan(10);
        expect(new Set(ends.map((end) => JSON.stringify(end)))).toStrictEqual(
            new Set([JSON.stringify([true, '', ['macos'], 1, pinned, true])]),
        );
        expect(unproved).toBeLessThanOrEqual(2);
        expect(Math.max(...fetches)).toBe(2);
        expect(fetches.slice(-8)).toStrictEqual([1, 1, 1, 1, 1, 1, 1, 1]);
    });

    test('a swap left halfway is finished by the bare update too, with nothing fetched', async () => {
        // Given - the old image gone, and its new copy still under its own name
        const { shelf, technology } = await held();
        await technology.delete(context, 'macos');
        await technology.fetch(context, 'next-macos', pinned);
        const guest = await technology.identity(context, 'next-macos');
        plantAt(shelf, 'next-macos', { fetched, guest, name: 'macos', source: pinned });
        const asked = technology.asked().length;

        // When - every image held is updated
        const done = await images(technology, shelf).update(context, { image: '' });

        // Then - the copy took the name
        expect([done, technology.asked().slice(asked), await standing(technology)]).toStrictEqual([
            { current: ['macos'], fetched: [] },
            ['rename next-macos macos'],
            ['macos'],
        ]);
    });

    test('a copy is no image, and goes with the image it replaces', async () => {
        // Given - macos, and a new copy an engine died before it swapped
        const { shelf, technology } = await held();
        await technology.fetch(context, 'next-macos', pinned);
        const guest = await technology.identity(context, 'next-macos');
        plantAt(shelf, 'next-macos', { fetched, guest, name: 'macos', source: pinned });
        const brick = images(technology, shelf);

        // When - the images are listed, then macos is deleted
        const { images: listed } = await brick.list(context, {});
        const deleted = await brick.delete(context, { image: 'macos' });

        // Then - the copy was listed as what is left of an update, and nothing is left
        expect([
            listed.map((one) => `${one.name} ${one.state}`),
            deleted,
            await standing(technology),
            await shelf.all(context),
        ]).toStrictEqual([
            ['macos older', 'macos-xcode absent', 'next-macos interrupted'],
            { download: { size: 5000 }, name: 'macos' },
            [],
            [],
        ]);
    });

    test('a copy whose guest was changed by hand is refused, and that guest left whole', async () => {
        // Given - a record of a whole copy, and another guest under its name
        const { shelf, technology } = await held();
        await technology.create(context, 'next-macos', 'macos');
        const byHand = await technology.identity(context, 'next-macos');
        plantAt(shelf, 'next-macos', { fetched, guest: 'gone', name: 'macos', source: pinned });

        // When - macos is updated
        const refused = await code(images(technology, shelf).update(context, { image: 'macos' }));

        // Then - it is refused for the name, and both guests stand
        expect([
            refused,
            await technology.identity(context, 'next-macos'),
            await standing(technology),
        ]).toStrictEqual(['image.build-left', byHand, ['macos', 'next-macos']]);
    });

    test('a list of guests that cannot be read clears no record of a build either', async () => {
        // Given - the record of an image built here, and a hypervisor that answers no list from the build on
        const technology = new Technology();
        const shelf = inProcess();
        plant(shelf, { fetched, machinefile: devFile, name: 'dev', source: base });
        const before = await shelf.all(context);
        const [brick] = builder(technology, shelf, new Map([[devFile, from(base)]]));
        technology.guests = async () => await Promise.reject(new Error('no list'));

        // When - the store itself is asked to build it
        const refused = await code(brick.build(context, { machinefile: devFile }));

        // Then - the record stands
        expect([refused, await shelf.all(context)]).toStrictEqual(['image.host-failed', before]);
    });

    test('images delete removes the guest its record names, never one of another case', async () => {
        // Given - dev built here, and DEV made by hand beside it
        const technology = new Technology({ name: 'dev' }, { identity: 'mine', name: 'DEV' });
        const shelf = inProcess();
        const stamp = clock().toJSON();
        plant(shelf, { fetched: stamp, machinefile: devFile, name: 'dev', source: base });

        // When - dev is deleted, its name typed for the doubt
        const deleted = await answering(
            'dev',
            async (asked) => await images(technology, shelf).delete(asked, { image: 'dev' }),
        );

        // Then - DEV stands
        expect([deleted, await standing(technology)]).toStrictEqual([{ name: 'dev' }, ['DEV']]);
    });
});
